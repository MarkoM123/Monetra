package rs.monetra.personal;

import android.app.*;
import android.content.*;
import org.json.*;

final class LocalAlerts {
    private static final String CHANNEL="balance-review";
    private static final String DEBIT="sms-debit-review";
    static boolean debitAllowed(Context c){
        NotificationManager n=c.getSystemService(NotificationManager.class);
        NotificationChannel channel=n.getNotificationChannel(DEBIT);
        return n.areNotificationsEnabled() && (channel==null || channel.getImportance()!=NotificationManager.IMPORTANCE_NONE);
    }
    static void cancelDebit(Context c){c.getSystemService(NotificationManager.class).cancel(DEBIT,1);}
    static void debit(Context c){
        try{
            SharedPreferences p=PlayCapture.prefs(c);
            if(!p.getBoolean("notifyDebit",false)||!debitAllowed(c))return;
            boolean sr=p.getBoolean("sr",true);
            NotificationManager n=c.getSystemService(NotificationManager.class);
            NotificationChannel channel=new NotificationChannel(DEBIT,sr?"Transakcije za proveru":"Transactions to review",NotificationManager.IMPORTANCE_DEFAULT);
            channel.setLockscreenVisibility(Notification.VISIBILITY_SECRET);
            n.createNotificationChannel(channel);
            Intent i=new Intent(c,MainActivity.class).setAction("rs.monetra.SMS_REVIEW")
                .addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP|Intent.FLAG_ACTIVITY_SINGLE_TOP);
            PendingIntent open=PendingIntent.getActivity(c,1,i,PendingIntent.FLAG_UPDATE_CURRENT|PendingIntent.FLAG_IMMUTABLE);
            n.notify(DEBIT,1,new Notification.Builder(c,DEBIT).setSmallIcon(android.R.drawable.ic_dialog_info)
                .setVisibility(Notification.VISIBILITY_SECRET).setAutoCancel(true).setContentIntent(open)
                .setContentTitle("Monetra").setContentText(sr?"Nova poruka za proveru.":"New message to review.").build());
        }catch(Exception ignored){/* A notification failure must never block queue delivery. */}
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
        if(!p.getBoolean("alerts",false)||!granted(c)||!id.matches("[a-zA-Z0-9-]{8,64}"))return;
        long now=System.currentTimeMillis();
        String key="sent."+id.hashCode();
        String token=PlayCapture.hash(event);
        if(token.equals(p.getString(key+".event","")))return;
        if(now-p.getLong(key,0)<p.getInt("interval",60)*60000L)return;
        boolean sr=p.getBoolean("sr",true);
        NotificationManager n=c.getSystemService(NotificationManager.class);
        NotificationChannel channel=new NotificationChannel(CHANNEL,sr?"Provera stanja":"Balance review",NotificationManager.IMPORTANCE_DEFAULT);
        channel.setLockscreenVisibility(Notification.VISIBILITY_SECRET);
        n.createNotificationChannel(channel);
        Intent i=new Intent(c,MainActivity.class).setAction("rs.monetra.REVIEW").putExtra("account",id)
            .addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP|Intent.FLAG_ACTIVITY_SINGLE_TOP);
        PendingIntent open=PendingIntent.getActivity(c,id.hashCode(),i,PendingIntent.FLAG_UPDATE_CURRENT|PendingIntent.FLAG_IMMUTABLE);
        n.notify(id.hashCode(),new Notification.Builder(c,CHANNEL).setSmallIcon(android.R.drawable.ic_dialog_info)
            .setVisibility(Notification.VISIBILITY_SECRET).setAutoCancel(true).setContentIntent(open)
            .setContentTitle(sr?"Monetra · Proverite stanje":"Monetra · Check your balance")
            .setContentText(sr?"Moguće neslaganje. Pregledajte transakcije.":"Possible discrepancy. Review transactions.").build());
        p.edit().putLong(key,now).putString(key+".event",token).apply();
    }
    static void inspect(Context c,String source,String text,long time,String event){
        try{
            SharedPreferences p=PlayCapture.prefs(c);
            p.edit().putLong("lastEvent",time).apply();
            if(!p.getBoolean("alerts",false)||!granted(c))return;
            BalanceSignal s=BalanceSignal.parse(text);
            if(s==null)return;
            String raw=new Vault().open("projection",p.getString("projection",""));
            if(raw==null)return;
            JSONObject obj=new JSONObject(raw);
            long age=time-obj.getLong("time");
            if(age<0||age>86400000L)return;
            JSONArray rows=obj.getJSONArray("rows");
            JSONObject found=null;
            for(int j=0;j<rows.length();j++){
                JSONObject row=rows.getJSONObject(j);
                if(!(row.getString("source").equals(source)||PlayCapturePolicy.yettelSource(source)&&PlayCapturePolicy.yettelSource(row.getString("source")))||!row.getString("last").equals(s.last))continue;
                if(found!=null)return;
                found=row;
            }
            if(found==null)return;
            // One message consumes the snapshot. Never chain guesses across delayed or duplicate alerts.
            p.edit().remove("projection").commit();
            if(s.mismatch(found.getLong("balance"),found.getLong("tolerance")))notifyAccount(c,found.getString("account"),event);
        }catch(Exception ignored){/* Foreground review remains authoritative. */}
    }
}
