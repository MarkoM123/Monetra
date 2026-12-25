package rs.monetra.personal;

import android.Manifest;
import android.app.NotificationManager;
import android.content.*;
import android.content.pm.PackageManager;
import android.database.Cursor;
import android.database.sqlite.SQLiteDatabase;
import android.security.keystore.*;
import android.util.Base64;
import java.security.*;
import java.util.*;
import javax.crypto.*;
import javax.crypto.spec.GCMParameterSpec;
import org.json.*;

/** Play-only encrypted queue and independent SMS/push permission gates.
 * All entry points serialize on this class. No old notification-SMS queue is imported.
 */
final class PlayCapture {
    static SharedPreferences prefs(Context c){return c.getSharedPreferences("play_monitor_v2",0);}
    static Set<String> sources(SharedPreferences p){return new HashSet<>(p.getStringSet("apps",Collections.emptySet()));}
    static boolean hasSource(Set<String> sources,String channel){
        for(String source:sources)if(PlayCapturePolicy.source(channel,source))return true;
        return false;
    }
    static boolean granted(Context c,String channel){
        if(PlayCapturePolicy.SMS.equals(channel))return c.checkSelfPermission(Manifest.permission.RECEIVE_SMS)==PackageManager.PERMISSION_GRANTED;
        return android.os.Build.VERSION.SDK_INT<27 ? BankListener.connected :
            c.getSystemService(NotificationManager.class).isNotificationListenerAccessGranted(new ComponentName(c,BankListener.class));
    }
    static boolean consented(SharedPreferences p,String channel){
        return p.getInt(channel+"_consent",0)==PlayCapturePolicy.VERSION;
    }
    static void clearChannel(Context c,String channel){
        try(SQLiteDatabase db=queue(c)){db.delete("events","channel=?",new String[]{channel});}
    }
    static void withdraw(Context c,SharedPreferences p,String channel){
        p.edit().putBoolean(channel+"_on",false).putInt(channel+"_consent",0)
            .putBoolean(channel+"_hadGrant",false).commit();
        // Delete unprocessed raw events for this channel. Previously booked ledger entries remain.
        if(PlayCapturePolicy.SMS.equals(channel))p.edit().remove("notifyDebit").remove("lastSms").apply();
        clearChannel(c,channel);LocalAlerts.clear(c);
    }
    static boolean active(Context c,SharedPreferences p,String channel){
        boolean permission=granted(c,channel);
        boolean knowRevocation=PlayCapturePolicy.SMS.equals(channel)||android.os.Build.VERSION.SDK_INT>=27;
        if(!permission&&knowRevocation&&p.getBoolean(channel+"_hadGrant",false)){
            withdraw(c,p,channel);
            return false;
        }
        if(permission&&consented(p,channel)&&!p.getBoolean(channel+"_hadGrant",false))
            p.edit().putBoolean(channel+"_hadGrant",true).commit();
        return PlayCapturePolicy.canMonitor(p.getInt(channel+"_consent",0),permission,
            p.getBoolean(channel+"_on",false),hasSource(sources(p),channel));
    }
    static boolean configure(Context c,SharedPreferences p,boolean smsOn,boolean pushOn,Set<String> updated,int days)throws Exception{
        active(c,p,PlayCapturePolicy.SMS);
        active(c,p,PlayCapturePolicy.PUSH);
        boolean sms=smsOn&&hasSource(updated,PlayCapturePolicy.SMS), push=pushOn&&hasSource(updated,PlayCapturePolicy.PUSH);
        if(sms&&!PlayCapturePolicy.canMonitor(p.getInt("sms_consent",0),granted(c,PlayCapturePolicy.SMS),true,true))return false;
        if(push&&!PlayCapturePolicy.canMonitor(p.getInt("push_consent",0),granted(c,PlayCapturePolicy.PUSH),true,true))return false;
        Set<String> removed=sources(p);removed.removeAll(updated);
        try(SQLiteDatabase db=queue(c)){
            for(String source:removed)db.delete("events","source_hash=?",new String[]{hash(source)});
            if(!sms)db.delete("events","channel=?",new String[]{PlayCapturePolicy.SMS});
            if(!push)db.delete("events","channel=?",new String[]{PlayCapturePolicy.PUSH});
        }
        return p.edit().putBoolean("sms_on",sms).putBoolean("push_on",push).putStringSet("apps",updated)
            .putInt("days",days).commit();
    }
    static SQLiteDatabase queue(Context c){
        SQLiteDatabase db=c.openOrCreateDatabase("play-inbox-v2.db",0,null);
        db.execSQL("CREATE TABLE IF NOT EXISTS events(id TEXT PRIMARY KEY,ts INTEGER,channel TEXT,source_hash TEXT,iv BLOB,body BLOB)");
        long limit=System.currentTimeMillis()-86400000L*prefs(c).getInt("days",7);
        if(db.delete("events","ts<?",new String[]{String.valueOf(limit)})>0)prefs(c).edit().putBoolean("expired",true).apply();
        return db;
    }
    static Key key()throws Exception{
        KeyStore ks=KeyStore.getInstance("AndroidKeyStore");ks.load(null);
        if(ks.containsAlias("play-inbox-v2"))return ks.getKey("play-inbox-v2",null);
        KeyGenerator g=KeyGenerator.getInstance("AES","AndroidKeyStore");
        g.init(new KeyGenParameterSpec.Builder("play-inbox-v2",KeyProperties.PURPOSE_ENCRYPT|KeyProperties.PURPOSE_DECRYPT)
            .setKeySize(256).setBlockModes("GCM").setEncryptionPaddings("NoPadding").setRandomizedEncryptionRequired(true).build());
        return g.generateKey();
    }
    static String hash(String s)throws Exception{
        return Base64.encodeToString(MessageDigest.getInstance("SHA-256").digest(s.getBytes("UTF-8")),Base64.NO_WRAP);
    }
    static void countSms(SharedPreferences p,String counter){
        p.edit().putLong(counter,Math.min(999999999L,p.getLong(counter,0)+1)).apply();
    }
    static void capture(Context c,String channel,String source,String transportKey,long sourceTime,String body)throws Exception{
        SharedPreferences p=prefs(c);
        if(!PlayCapturePolicy.source(channel,source)||!active(c,p,channel)||!sources(p).contains(source))return;
        String text=PlayCapturePolicy.sanitize(body);
        if(text==null){
            if(PlayCapturePolicy.SMS.equals(channel))countSms(p,"smsFiltered");
            return;
        }
        String key=hash(channel+"|"+source+"|"+transportKey);
        String id=hash(key+"|"+sourceTime+"|"+text);
        long now=System.currentTimeMillis();
        JSONObject obj=new JSONObject().put("id",id).put("key",key).put("source",source).put("time",now).put("text",text);
        Cipher cipher=Cipher.getInstance("AES/GCM/NoPadding");cipher.init(Cipher.ENCRYPT_MODE,key());
        cipher.updateAAD(id.getBytes("UTF-8"));byte[] payload=cipher.doFinal(obj.toString().getBytes("UTF-8"));
        try(SQLiteDatabase db=queue(c)){
            db.execSQL("INSERT OR IGNORE INTO events VALUES(?,?,?,?,?,?)",new Object[]{id,now,channel,hash(source),cipher.getIV(),payload});
            if(android.database.DatabaseUtils.longForQuery(db,"SELECT changes()",null)==1){
                if(PlayCapturePolicy.SMS.equals(channel)){
                    p.edit().putLong("lastSms",now).apply();countSms(p,"smsAccepted");
                    if(PlayCapturePolicy.accountDebit(text)||PlayCapturePolicy.yettelSource(source) && text.matches("(?isu)^(karticom|na tvoj teku[ćc]i ra[čc]un je upla[ćc]eno).*")||source.equalsIgnoreCase("sms:direct:POSTED") && text.matches("(?isu)^pla[ćc]eno kart\\.br\\..*"))LocalAlerts.debit(c);
                }
                LocalAlerts.inspect(c,source,text,now,id);
            }
            // Bound pending raw storage even if the app stays closed. Signal truncation without logging content.
            long count=android.database.DatabaseUtils.queryNumEntries(db,"events");
            if(count>500){
                db.execSQL("DELETE FROM events WHERE id IN (SELECT id FROM events ORDER BY ts,rowid LIMIT ?)",new Object[]{count-500});
                p.edit().putBoolean("expired",true).apply();
            }
        }
    }
    static JSONArray read(Context c,String ack)throws Exception{
        SharedPreferences p=prefs(c);
        boolean sms=active(c,p,PlayCapturePolicy.SMS),push=active(c,p,PlayCapturePolicy.PUSH);
        JSONArray rows=new JSONArray();
        try(SQLiteDatabase db=queue(c)){
            if(ack!=null){
                if("*".equals(ack))db.delete("events",null,null);
                else db.delete("events","id=?",new String[]{ack});
            }else if(sms||push){
                String selection=sms&&push?"channel IN (?,?)":"channel=?";
                String[] args=sms&&push?new String[]{"sms","push"}:new String[]{sms?"sms":"push"};
                try(Cursor cur=db.query("events",new String[]{"id","iv","body"},selection,args,null,null,"ts,rowid","25")){
                    while(cur.moveToNext()){
                        Cipher cipher=Cipher.getInstance("AES/GCM/NoPadding");
                        cipher.init(Cipher.DECRYPT_MODE,key(),new GCMParameterSpec(128,cur.getBlob(1)));
                        cipher.updateAAD(cur.getString(0).getBytes("UTF-8"));
                        JSONObject row=new JSONObject(new String(cipher.doFinal(cur.getBlob(2)),"UTF-8"));
                        if(sources(p).contains(row.getString("source")))rows.put(row);
                    }
                }
            }
        }
        return rows;
    }
}
