package rs.monetra.personal;

import android.app.*;
import android.content.*;
import org.json.*;

final class LocalAlerts {
    private static final String CHANNEL="balance-review";
    private static final String DEBIT="sms-debit-review";
    static void createChannels(Context c,boolean sr){
        NotificationManager manager=c.getSystemService(NotificationManager.class);
        for(String id:new String[]{CHANNEL,DEBIT}){
            String name=id.equals(CHANNEL)?(sr?"Provera stanja":"Balance review"):
                (sr?"Transakcije za proveru":"Transactions to review");
            NotificationChannel channel=new NotificationChannel(id,name,NotificationManager.IMPORTANCE_HIGH);
            channel.setLockscreenVisibility(Notification.VISIBILITY_SECRET);
            manager.createNotificationChannel(channel);
        }
    }
    static void disableBalance(Context c){
        PlayCapture.prefs(c).edit().remove("projection").apply();
        cancelGroup(c,CHANNEL);
    }
    static void cancelGroup(Context c,String id){
        try{
            NotificationManager n=c.getSystemService(NotificationManager.class);
            for(android.service.notification.StatusBarNotification sb:n.getActiveNotifications())
                if(id.equals(sb.getNotification().getChannelId()))n.cancel(sb.getTag(),sb.getId());
        }catch(RuntimeException ignored){}
    }
    static boolean debitAllowed(Context c){
        NotificationManager n=c.getSystemService(NotificationManager.class);
        NotificationChannel channel=n.getNotificationChannel(DEBIT);
        return n.areNotificationsEnabled() && (channel==null || channel.getImportance()!=NotificationManager.IMPORTANCE_NONE);
    }
    static void cancelDebit(Context c){cancelGroup(c,DEBIT);}
    // Android ignores extras for PendingIntent equality. Use an opaque data
    // URI as well as a stable tag so hash collisions cannot cross-route taps.
    static PendingIntent tap(Context c,Intent target,String token){
        target.setData(android.net.Uri.fromParts("monetra",token,null));
        return PendingIntent.getActivity(c,token.hashCode(),target,
            PendingIntent.FLAG_UPDATE_CURRENT|PendingIntent.FLAG_IMMUTABLE);
    }
    private static final String FAILURE="posting-retry";
    static void cancelFailure(Context c){
        try{c.getSystemService(NotificationManager.class).cancel(FAILURE,FAILURE.hashCode());}
        catch(RuntimeException ignored){}
    }
    static void interrupted(Context c){
        try{
            SharedPreferences p=PlayCapture.prefs(c);
            NotificationManager n=c.getSystemService(NotificationManager.class);
            if(!p.getBoolean("notifyDebit",true)||!n.areNotificationsEnabled())return;
            boolean sr=p.getBoolean("sr",true);
            NotificationChannel channel=new NotificationChannel("service",sr?"Sistemska obaveštenja":"Service notifications",NotificationManager.IMPORTANCE_DEFAULT);
            channel.setLockscreenVisibility(Notification.VISIBILITY_SECRET);
            n.createNotificationChannel(channel);
            Intent i=new Intent(c,MainActivity.class).setAction("rs.monetra.CENTER")
                .addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP|Intent.FLAG_ACTIVITY_SINGLE_TOP);
            n.notify(FAILURE,FAILURE.hashCode(),new Notification.Builder(c,"service")
                .setSmallIcon(R.drawable.monetra_notice).setVisibility(Notification.VISIBILITY_SECRET)
                .setAutoCancel(true).setOnlyAlertOnce(true).setContentIntent(tap(c,i,FAILURE))
                .setContentTitle("Monetra").setContentText(sr?"Proveri automatsko praćenje.":"Check automatic tracking.").build());
        }catch(RuntimeException ignored){}
    }
    static void debit(Context c,boolean test){debit(c,test,null,null,"test",false);}
    static void debit(Context c,boolean test,String receipt,String text,String state,boolean allowPreview){
        try{
            SharedPreferences p=PlayCapture.prefs(c);
            if(!p.getBoolean("notifyDebit",true)){diagnose(c,"disabled");return;}
            if(!debitAllowed(c)){diagnose(c,"blocked");return;}
            boolean sr=p.getBoolean("sr",true);
            NotificationManager n=c.getSystemService(NotificationManager.class);
            NotificationChannel channel=new NotificationChannel(DEBIT,sr?"Transakcije za proveru":"Transactions to review",NotificationManager.IMPORTANCE_HIGH);
            channel.setLockscreenVisibility(Notification.VISIBILITY_SECRET);
            n.createNotificationChannel(channel);
            Intent i=new Intent(c,MainActivity.class).setAction("rs.monetra.SMS_REVIEW")
                .addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP|Intent.FLAG_ACTIVITY_SINGLE_TOP);
            if(receipt!=null)i.putExtra("receipt",receipt);
            String mode=!allowPreview||c.getSystemService(KeyguardManager.class).isKeyguardLocked()?"private":p.getString("preview","private");
            BalanceSignal signal=null;
            if(text!=null && !"private".equals(mode)){
                try{signal=BalanceSignal.parse(text);}catch(RuntimeException ignored){}
            }
            String body=test?(sr?"Probno obaveštenje Monetre.":"Monetra test notification."):
                BalanceSignal.preview(mode,sr,signal);
            String token=DEBIT+"."+(test?"test":receipt);
            PendingIntent open=tap(c,i,token);
            if(!test&&"kind".equals(mode)&&signal==null&&("automatic".equals(state)||"confirmed".equals(state)))
                body=sr?"Transakcija je knjižena.":"Transaction posted.";
            n.notify(token,token.hashCode(),new Notification.Builder(c,DEBIT).setSmallIcon(R.drawable.monetra_notice).setColor(0xff08634f)
                .setLargeIcon(android.graphics.drawable.Icon.createWithResource(c,R.drawable.icon))
                .setVisibility(Notification.VISIBILITY_SECRET).setAutoCancel(true).setContentIntent(open)
                .setContentTitle("Monetra").setContentText(body).build());
            diagnose(c,"sent");
        }catch(Exception ignored){diagnose(c,"error");/* A notification failure must never block queue delivery. */}
    }
    static void diagnose(Context c,String state){
        PlayCapture.prefs(c).edit().putString("noticeState",state).putLong("lastNotice",System.currentTimeMillis()).apply();
    }
    static boolean granted(Context c){
        NotificationManager n=c.getSystemService(NotificationManager.class);
        NotificationChannel ch=n.getNotificationChannel(CHANNEL);
        return n.areNotificationsEnabled()&&(ch==null||ch.getImportance()!=NotificationManager.IMPORTANCE_NONE);
    }
    static void clear(Context c){
        PlayCapture.prefs(c).edit().remove("projection").apply();
        c.getSystemService(NotificationManager.class).cancelAll();
    }
    static void notifyAccount(Context c,String id,String event)throws Exception{
        SharedPreferences p=PlayCapture.prefs(c);
        if(!p.getBoolean("alerts",true)||!granted(c)||!id.matches("[a-zA-Z0-9-]{8,64}"))return;
        long now=System.currentTimeMillis();
        String key="sent."+PlayCapture.hash(id);
        String token=PlayCapture.hash(event);
        if(token.equals(p.getString(key+".event","")))return;
        if(now-p.getLong(key,0)<p.getInt("interval",5)*60000L)return;
        boolean sr=p.getBoolean("sr",true);
        NotificationManager n=c.getSystemService(NotificationManager.class);
        NotificationChannel channel=new NotificationChannel(CHANNEL,sr?"Provera stanja":"Balance review",NotificationManager.IMPORTANCE_HIGH);
        channel.setLockscreenVisibility(Notification.VISIBILITY_SECRET);
        n.createNotificationChannel(channel);
        Intent i=new Intent(c,MainActivity.class).setAction("rs.monetra.REVIEW").putExtra("account",id)
            .addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP|Intent.FLAG_ACTIVITY_SINGLE_TOP);
        PendingIntent open=tap(c,i,token);
        n.notify(CHANNEL+"."+token,token.hashCode(),new Notification.Builder(c,CHANNEL).setSmallIcon(R.drawable.monetra_notice).setColor(0xff08634f)
                .setLargeIcon(android.graphics.drawable.Icon.createWithResource(c,R.drawable.icon))
            .setVisibility(Notification.VISIBILITY_SECRET).setAutoCancel(true).setContentIntent(open)
            .setContentTitle(sr?"Monetra · Proverite stanje":"Monetra · Check your balance")
            .setContentText(sr?"Moguće neslaganje. Pregledajte transakcije.":"Possible discrepancy. Review transactions.").build());
        p.edit().putLong(key,now).putString(key+".event",token).apply();
    }
    static void inspect(Context c,String source,String text,long time,String event){
        try{
            SharedPreferences p=PlayCapture.prefs(c);
            p.edit().putLong("lastEvent",time).apply();
            BalanceSignal s=BalanceSignal.parse(text);
            if(s==null)return;
            p.edit().putLong("lastBalanceSignal",time).apply();
            if(!p.getBoolean("alerts",true)||!granted(c))return;
            String raw=new Vault().open("projection",p.getString("projection",""));
            if(raw==null)return;
            JSONObject obj=new JSONObject(raw);
            long age=time-obj.getLong("time");
            if(age<0||age>86400000L)return;
            JSONArray rows=obj.getJSONArray("rows");
            // For messages without card endings use an explicit sender-account link if available,
            // otherwise only a unique account already linked to this sender. Never guess between accounts.
            JSONObject found=null, fallback=null;
            boolean ambiguous=false, fallbackAmbiguous=false;
            for(int j=0;j<rows.length();j++){
                JSONObject row=rows.getJSONObject(j);
                if(!(row.getString("source").equals(source)||(source.equalsIgnoreCase("sms:direct:POSTED")&&row.getString("source").equalsIgnoreCase(source))||PlayCapturePolicy.yettelSource(source)&&PlayCapturePolicy.yettelSource(row.getString("source"))))continue;
                if(row.getString("last").equals(s.last)){
                    if(found!=null&&!found.getString("account").equals(row.getString("account")))ambiguous=true;
                    else found=row;
                }else if(s.last.isEmpty()){
                    if(fallback!=null&&!fallback.getString("account").equals(row.getString("account")))fallbackAmbiguous=true;
                    else fallback=row;
                }
            }
            if(ambiguous)return;
            if(found==null&&!fallbackAmbiguous)found=fallback;
            if(found==null)return;
            // Consume every mapping of this account, not the unrelated accounts.
            JSONArray remaining=new JSONArray();
            for(int j=0;j<rows.length();j++)if(!rows.getJSONObject(j).getString("account").equals(found.getString("account")))remaining.put(rows.getJSONObject(j));
            p.edit().putString("projection",new Vault().seal("projection",new JSONObject().put("time",obj.getLong("time")).put("rows",remaining).toString())).commit();
            if(s.mismatch(found.getLong("balance"),found.getLong("tolerance")))notifyAccount(c,found.getString("account"),event);
        }catch(Exception ignored){/* Foreground review remains authoritative. */}
    }
}
