package rs.monetra.personal;

import android.Manifest;
import android.app.*;
import android.content.*;
import android.content.pm.*;
import android.webkit.JavascriptInterface;
import java.util.*;
import org.json.*;

/** Play release bridge. Independent affirmative opt-in, system grants and enable switches. */
public final class BankBridge {
    private final Activity a;
    private final PostingTaps taps=new PostingTaps();
    private void route(Intent i){
        if(i==null)return;
        String action=i.getAction();
        String field="rs.monetra.CENTER".equals(action)?"notice":
            "rs.monetra.SMS_REVIEW".equals(action)?"receipt":
            "rs.monetra.REVIEW".equals(action)?"account":null;
        if(field==null)return;
        try{taps.accept(action,i.getStringExtra(field));}
        catch(RuntimeException ignored){/* Untrusted or malformed external intent. */}
        i.setAction(null);
    }
    BankBridge(Activity activity){
        a=activity;
        ((MainActivity)a).notificationTap=this::route;
        route(a.getIntent());
        Context app=activity.getApplicationContext();
        new Thread(()->PostingJob.recover(app),"monetra-resume").start();
    }
    @JavascriptInterface public void settingsChannel(String channel,String lang){
        if(!PlayCapturePolicy.channel(channel))return;
        a.runOnUiThread(()->{
            boolean sr="sr".equals(lang),sms=PlayCapturePolicy.SMS.equals(channel);
            String title=sms?(sr?"Dozvoliti nove bankarske SMS poruke?":"Allow new bank transaction SMS?"):
                (sr?"Dozvoliti bankarske push notifikacije?":"Allow bank push notifications?");
            String body=sms?
                (sr?"Android dozvola za prijem SMS poruka (RECEIVE_SMS) aplikaciji dostavlja nove dolazne poruke i dok nije otvorena. Monetra ne čita istoriju, ne šalje SMS i ne postaje podrazumevana SMS aplikacija. Obrađuje samo buduće poruke izričito odabranih pošiljalaca banaka radi prepoznavanja iznosa, valute, trgovca, završnih cifara kartice i stanja. Ostali pošiljaoci se odbacuju pre čitanja teksta; filteri za kodove i nevezane poruke nisu nepogrešivi.":
                "Android RECEIVE_SMS delivers newly incoming SMS messages even when Monetra is closed. Monetra does not read historical messages, send SMS or become your default SMS app. It processes only future messages from explicitly selected bank senders to identify amounts, currencies, merchants, card endings and balances. Other senders are discarded before reading the body; authentication and non-transaction filters are not perfect."):
                (sr?"Android pristup obaveštenjima može omogućiti pristup svim obaveštenjima i dok Monetra nije otvorena. Monetra prihvata samo odabrane, unapred proverene bankarske aplikacije radi prepoznavanja transakcija. SMS aplikacije i obaveštenja tipa poruka se ne obrađuju ovim kanalom.":
                "Android notification access may grant access to all notifications even when Monetra is closed. Monetra accepts only selected, reviewed bank applications to detect transactions. SMS apps and message-style notifications are not processed through this channel.");
            body+=sr?"\n\nPrihvaćeni podaci se privremeno šifruju na uređaju i lokalno pregledaju ili opciono knjiže. Monetra nema server za ove podatke i ne šalje ih preko mreže. Praćenje je opciono: izaberi izvor i posebno ga uključi. Zaustavljanje ili detektovan opoziv dozvole briše neobrađeni red tog kanala; knjižene stavke ostaju. Ručno evidentiranje radi bez dozvole.":
                "\n\nAccepted data is temporarily encrypted on-device and locally reviewed or optionally posted. Monetra has no server for this data and does not send it over the network. Tracking is optional: choose sources and separately turn it on. Stopping or detected permission revocation clears that channel's pending queue; posted entries remain. Manual entry works without access.";
            new AlertDialog.Builder(a).setTitle(title).setMessage(body)
                .setNeutralButton(sr?"Privatnost":"Privacy policy",(d,w)->((MainActivity)a).showPrivacy(lang))
                .setNegativeButton(sr?"Ne sada":"Not now",null)
                .setPositiveButton(sr?"Slažem se – nastavi":"I agree – continue",(d,w)->{
                    synchronized(PlayCapture.class){
                        SharedPreferences p=PlayCapture.prefs(a);PlayCapture.active(a,p,channel);
                        if(!p.edit().remove(channel+"_lost").putInt(channel+"_consent",PlayCapturePolicy.VERSION)
                            .putBoolean(channel+"_hadGrant",PlayCapture.granted(a,channel)).commit())return;
                    }
                    if(sms){
                        if(!PlayCapture.granted(a,channel))a.requestPermissions(new String[]{Manifest.permission.RECEIVE_SMS},4201);
                    }else if(!PlayCapture.granted(a,channel)||!BankListener.connected){
                        try{
                            if(PlayCapture.granted(a,channel))android.service.notification.NotificationListenerService.requestRebind(new ComponentName(a,BankListener.class));
                        }catch(RuntimeException ignored){}
                        try{a.startActivity(new Intent(android.provider.Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS));}
                        catch(RuntimeException ignored){android.widget.Toast.makeText(a,sr?"Podešavanje nije dostupno":"Settings unavailable",android.widget.Toast.LENGTH_LONG).show();}
                    }
                }).show();
        });
    }
    @JavascriptInterface public void settings(String lang){settingsChannel(PlayCapturePolicy.PUSH,lang);}
    @JavascriptInterface public void withdrawChannel(String channel){
        if(!PlayCapturePolicy.channel(channel))return;
        synchronized(PlayCapture.class){PlayCapture.withdraw(a,PlayCapture.prefs(a),channel);}
    }
    @JavascriptInterface public void withdraw(){withdrawChannel("sms");withdrawChannel("push");}
    @JavascriptInterface public String apps()throws JSONException{
        JSONObject result=new JSONObject();
        for(String pkg:PlayCapturePolicy.BANKS){
            try{
                ApplicationInfo info=a.getPackageManager().getApplicationInfo(pkg,0);
                if(info.enabled)result.put(pkg,a.getPackageManager().getApplicationLabel(info).toString());
            }catch(PackageManager.NameNotFoundException e){/* Bank not installed; no unrelated app discovery. */}
        }
        return result.toString();
    }
    @JavascriptInterface public void enableReviewAlerts(String language){
        a.runOnUiThread(()->{
            SharedPreferences p=PlayCapture.prefs(a);
            p.edit().putBoolean("alerts",true).putBoolean("notifyDebit",true).putBoolean("sr","sr".equals(language)).apply();
            if(android.os.Build.VERSION.SDK_INT>=33&&a.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS)!=PackageManager.PERMISSION_GRANTED){
                a.requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS},341);
            }else if(!LocalAlerts.debitAllowed(a)||!LocalAlerts.granted(a)){
                try{a.startActivity(new Intent(android.provider.Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(android.provider.Settings.EXTRA_APP_PACKAGE,a.getPackageName()));}catch(Exception ignored){}
            }
        });
    }
    @JavascriptInterface public void testNotification(String language){a.runOnUiThread(()->{PlayCapture.prefs(a).edit().putBoolean("sr","sr".equals(language)).apply();LocalAlerts.debit(a,true);});}
    @JavascriptInterface public void debitAlerts(boolean enabled,String language){
        a.runOnUiThread(()->{
            SharedPreferences p=PlayCapture.prefs(a);
            if(enabled&&!PlayCapture.active(a,p,"sms")&&!PlayCapture.active(a,p,"push"))return;
            p.edit().putBoolean("notifyDebit",enabled).putBoolean("sr","sr".equals(language)).apply();
            if(!enabled){LocalAlerts.cancelDebit(a);return;}
            if(android.os.Build.VERSION.SDK_INT>=33&&a.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS)!=PackageManager.PERMISSION_GRANTED){
                a.requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS},341);
            }else if(!LocalAlerts.debitAllowed(a)){
                try{a.startActivity(new Intent(android.provider.Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(android.provider.Settings.EXTRA_APP_PACKAGE,a.getPackageName()));}catch(Exception ignored){}
            }
        });
    }
    @JavascriptInterface public void alerts(boolean enabled,int minutes,String language){
        a.runOnUiThread(()->{
            PlayCapture.prefs(a).edit().putBoolean("alerts",enabled).putBoolean("sr","sr".equals(language))
                .putInt("interval",Math.max(5,Math.min(1440,minutes))).apply();
            if(!enabled){LocalAlerts.disableBalance(a);return;}
            if(android.os.Build.VERSION.SDK_INT>=33&&a.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS)!=PackageManager.PERMISSION_GRANTED){
                a.requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS},341);
            }else if(!LocalAlerts.granted(a)){
                try{a.startActivity(new Intent(android.provider.Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(android.provider.Settings.EXTRA_APP_PACKAGE,a.getPackageName()));}catch(Exception ignored){}
            }
        });
    }
    @JavascriptInterface public void project(String rows){
        synchronized(PlayCapture.class){
            SharedPreferences p=PlayCapture.prefs(a);
            if(!p.getBoolean("alerts",true))return;
            try{
                String value=new JSONObject().put("time",System.currentTimeMillis()).put("rows",new JSONArray(rows)).toString();
                p.edit().putString("projection",new Vault().seal("projection",value)).commit();
            }catch(Exception ignored){LocalAlerts.clear(a);}
        }
    }
    @JavascriptInterface public void mismatch(String account,String event){try{LocalAlerts.notifyAccount(a,account,event);}catch(Exception ignored){}}
    @JavascriptInterface public String previewMode(){return PlayCapture.prefs(a).getString("preview","private");}
    @JavascriptInterface public void setPreviewMode(String mode,String lang){
        if(!Arrays.asList("private","kind","amount").contains(mode))return;
        synchronized(PlayCapture.class){
            PlayCapture.prefs(a).edit().putString("preview",mode).putBoolean("sr","sr".equals(lang)).apply();
            LocalAlerts.cancelDebit(a);
        }
    }
    private NotificationChannel channel(String id,boolean sr){
        String title="budget".equals(id)?(sr?"Budžeti":"Budgets"):
            "reminder".equals(id)?(sr?"Podsetnici":"Reminders"):(sr?"Sistemska obaveštenja":"Service notifications");
        NotificationChannel ch=new NotificationChannel(id,title,NotificationManager.IMPORTANCE_DEFAULT);
        ch.setLockscreenVisibility(Notification.VISIBILITY_SECRET);
        return ch;
    }
    @JavascriptInterface public void notificationSettings(String lang){
        a.runOnUiThread(()->{
            try{
                NotificationManager manager=a.getSystemService(NotificationManager.class);
                LocalAlerts.createChannels(a,"sr".equals(lang));
                for(String id:new String[]{"budget","reminder","service"})manager.createNotificationChannel(channel(id,"sr".equals(lang)));
                a.startActivity(new Intent(android.provider.Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(android.provider.Settings.EXTRA_APP_PACKAGE,a.getPackageName()));
            }catch(RuntimeException ignored){android.widget.Toast.makeText(a,"Settings unavailable",android.widget.Toast.LENGTH_SHORT).show();}
        });
    }
    @JavascriptInterface public void localNotice(String id,String key,String lang){
        if(!Arrays.asList("budget","reminder","service").contains(id)||key==null||key.length()>150)return;
        try{
            SharedPreferences p=PlayCapture.prefs(a);
            NotificationManager manager=a.getSystemService(NotificationManager.class);
            if(!manager.areNotificationsEnabled())return;
            boolean sr="sr".equals(lang);
            String token="local."+PlayCapture.hash(key);
            if(p.contains(token))return;
            manager.createNotificationChannel(channel(id,sr));
            if(manager.getNotificationChannel(id).getImportance()==NotificationManager.IMPORTANCE_NONE)return;
            Intent i=new Intent(a,MainActivity.class).setAction("rs.monetra.CENTER").putExtra("notice",key)
                .addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP|Intent.FLAG_ACTIVITY_SINGLE_TOP);
            PendingIntent tap=LocalAlerts.tap(a,i,token);
            String body="budget".equals(id)?(sr?"Proveri potrošnju u budžetu.":"Review your spending limit."):
                "reminder".equals(id)?(sr?"Predstoji obaveza.":"A payment is due soon."):(sr?"Proveri automatsko praćenje.":"Check automatic tracking.");
            manager.notify(token,token.hashCode(),new Notification.Builder(a,id).setSmallIcon(R.drawable.monetra_notice)
                .setLargeIcon(android.graphics.drawable.Icon.createWithResource(a,R.drawable.icon))
                .setVisibility(Notification.VISIBILITY_SECRET).setAutoCancel(true).setContentIntent(tap)
                .setContentTitle("Monetra").setContentText(body).build());
            p.edit().putBoolean(token,true).apply();
        }catch(Exception ignored){}
    }
    // Only the visible, authenticated foreground Monitor consumes a target.
    @JavascriptInterface public String review(){return taps.take();}
    @JavascriptInterface public String status()throws JSONException{
        synchronized(PlayCapture.class){
            SharedPreferences p=PlayCapture.prefs(a);
            boolean sms=PlayCapture.active(a,p,"sms"),push=PlayCapture.active(a,p,"push");
            boolean smsGranted=PlayCapture.granted(a,"sms"),pushGranted=PlayCapture.granted(a,"push");
            return PostingQueue.status(a,p).put("play",true).put("sms","direct").put("apps",new JSONArray(PlayCapture.sources(p)))
                .put("on",sms||push).put("granted",smsGranted||pushGranted).put("connected",BankListener.connected)
                .put("smsOn",sms).put("pushOn",push).put("smsGranted",smsGranted).put("pushGranted",pushGranted)
                .put("smsLost",p.getBoolean("sms_lost",false)).put("pushLost",p.getBoolean("push_lost",false))
                .put("smsConsented",PlayCapture.consented(p,"sms")).put("pushConsented",PlayCapture.consented(p,"push"))
                .put("smsAccepted",p.getLong("smsAccepted",0)).put("smsFiltered",p.getLong("smsFiltered",0)).put("smsErrors",p.getLong("smsErrors",0))
                .put("lastNotice",p.getLong("lastNotice",0)).put("noticeState",p.getString("noticeState","")).put("lastBalanceSignal",p.getLong("lastBalanceSignal",0)).put("lastSms",p.getLong("lastSms",0)).put("notifyDebit",p.getBoolean("notifyDebit",true)).put("debitAllowed",LocalAlerts.debitAllowed(a))
                .put("notifications",LocalAlerts.granted(a)).put("alerts",p.getBoolean("alerts",true)).put("interval",p.getInt("interval",5)).put("lastEvent",p.getLong("lastEvent",0))
                .put("days",p.getInt("days",7)).put("expired",p.getBoolean("expired",false)).toString();
        }
    }
    @JavascriptInterface public boolean configure(boolean on,String names,int days){return false;} // Legacy route never enables Play capture.
    @JavascriptInterface public boolean configurePlay(boolean smsOn,boolean pushOn,String names,int days)throws Exception{
        if(names==null||names.length()>8192||!(days==1||days==7||days==30))return false;
        JSONArray list=new JSONArray(names);if(list.length()>32)return false;
        Set<String> set=new HashSet<>();
        JSONObject installed=new JSONObject(apps());
        for(int i=0;i<list.length();i++){
            String source=list.getString(i);
            if(!PlayCapturePolicy.validSmsSource(source)&&!(PlayCapturePolicy.bankApp(source)&&installed.has(source)))return false;
            set.add(source);
        }
        synchronized(PlayCapture.class){
            boolean applied=PlayCapture.configure(a,PlayCapture.prefs(a),smsOn,pushOn,set,days);
            if(applied)PostingJob.recover(a);
            return applied;
        }
    }
    @JavascriptInterface public String batch()throws Exception{
        synchronized(PlayCapture.class){return PostingQueue.batch(a).toString();}
    }
    @JavascriptInterface public boolean validBatch(String ids){
        synchronized(PlayCapture.class){
            try{
                if(ids==null||ids.length()>4096)return false;
                JSONArray list=new JSONArray(ids);
                Set<String> requested=new HashSet<>();
                for(int i=0;i<list.length();i++)requested.add(list.getString(i));
                return PostingQueue.valid(a,requested);
            }catch(Exception e){return false;}
        }
    }
    @JavascriptInterface public void ackEvent(String id,String state,String notice,boolean allowPreview)throws Exception{
        synchronized(PlayCapture.class){PostingQueue.acknowledge(a,id,state,notice,allowPreview);}
    }
    @JavascriptInterface public void ack(String id)throws Exception{
        if(!"*".equals(id)){ackEvent(id,"review","e:"+id,false);return;}
        synchronized(PlayCapture.class){
            try(android.database.sqlite.SQLiteDatabase db=PlayCapture.queue(a)){
                db.delete("events",null,null);
                PostingQueue.recovered(a);
            }
        }
    }
}
