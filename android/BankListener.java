package rs.monetra.personal;

import android.app.Notification;
import android.app.NotificationManager;
import android.content.*;
import android.database.Cursor;
import android.database.sqlite.SQLiteDatabase;
import android.security.keystore.*;
import android.service.notification.*;
import android.util.Base64;
import java.security.*;
import javax.crypto.*;
import javax.crypto.spec.GCMParameterSpec;
import org.json.*;

public final class BankListener extends NotificationListenerService {
    static volatile boolean connected;
    static SharedPreferences prefs(Context c){return c.getSharedPreferences("monitor",0);}
    static boolean granted(Context c) {
        return android.os.Build.VERSION.SDK_INT < 27 ? connected : c.getSystemService(NotificationManager.class)
            .isNotificationListenerAccessGranted(new ComponentName(c, BankListener.class));
    }
    static boolean permitted(Context c, SharedPreferences p){
        boolean grant = granted(c);
        if (!grant && android.os.Build.VERSION.SDK_INT >= 27 && p.getBoolean("hadGrant",false)) {
            // System revocation requires a fresh affirmative choice before re-enabling.
            p.edit().putBoolean("on",false).putInt("consent",0).putBoolean("hadGrant",false).commit();
        } else if (grant && p.getInt("consent",0)==NotificationConsent.VERSION && !p.getBoolean("hadGrant",false)) {
            p.edit().putBoolean("hadGrant",true).commit();
        }
        return NotificationConsent.canMonitor(p.getInt("consent",0),grant,p.getBoolean("on",false),
            !p.getStringSet("apps",java.util.Collections.emptySet()).isEmpty());
    }
    static SQLiteDatabase queue(Context c){
        SQLiteDatabase db=c.openOrCreateDatabase("inbox.db",0,null);
        db.execSQL("CREATE TABLE IF NOT EXISTS events(id TEXT PRIMARY KEY, ts INTEGER, iv BLOB, body BLOB)");
        long limit=System.currentTimeMillis()-86400000L*prefs(c).getInt("days",7);
        int expired=db.delete("events","ts<?",new String[]{String.valueOf(limit)});
        if(expired>0) prefs(c).edit().putBoolean("expired",true).apply();
        return db;
    }
    static Key key() throws Exception{
        KeyStore ks=KeyStore.getInstance("AndroidKeyStore");
        ks.load(null);
        if(ks.containsAlias("inbox-v1"))return ks.getKey("inbox-v1",null);
        KeyGenerator g=KeyGenerator.getInstance("AES","AndroidKeyStore");
        g.init(new KeyGenParameterSpec.Builder("inbox-v1",KeyProperties.PURPOSE_ENCRYPT|KeyProperties.PURPOSE_DECRYPT)
            .setBlockModes("GCM").setEncryptionPaddings("NoPadding").build());
        return g.generateKey();
    }
    static String hash(String s)throws Exception{
        return Base64.encodeToString(MessageDigest.getInstance("SHA-256").digest(s.getBytes("UTF-8")),2);
    }
    public void onListenerConnected(){connected=true;}
    public void onListenerDisconnected(){connected=false;}
    // A dismissal is not a cancellation of a payment. Keep the original event.
    public void onNotificationPosted(StatusBarNotification sb){
        synchronized(BankListener.class){
            SharedPreferences p=prefs(this);
            String source=sb.getPackageName();
            if(!permitted(this,p)) return;
            java.util.Set<String> allowed=p.getStringSet("apps",java.util.Collections.emptySet());
            String prefix="sms:"+source+":";
            boolean sms=allowed.stream().anyMatch(x->x.startsWith(prefix));
            if(!sms&&!allowed.contains(source))return;
            try{
                Notification n=sb.getNotification();
                if(n.visibility==Notification.VISIBILITY_SECRET||(n.flags&Notification.FLAG_GROUP_SUMMARY)!=0)return;
                CharSequence title=n.extras.getCharSequence(Notification.EXTRA_TITLE,"");
                CharSequence body=n.extras.getCharSequence(Notification.EXTRA_TEXT,"");
                CharSequence expanded=n.extras.getCharSequence(Notification.EXTRA_BIG_TEXT,"");
                String s;
                if(sms){
                    if(!source.equals(android.provider.Telephony.Sms.getDefaultSmsPackage(this)))return;
                    String sender=title.toString().trim();
                    if(android.os.Build.VERSION.SDK_INT>=30 && n.extras.containsKey(Notification.EXTRA_MESSAGES)){
                        java.util.List<Notification.MessagingStyle.Message> messages=Notification.MessagingStyle.Message.getMessagesFromBundleArray(n.extras.getParcelableArray(Notification.EXTRA_MESSAGES));
                        if(messages.isEmpty())return;
                        Notification.MessagingStyle.Message latest=messages.get(messages.size()-1);
                        if(latest.getSenderPerson()==null||latest.getSenderPerson().getName()==null||latest.getText()==null)return;
                        sender=latest.getSenderPerson().getName().toString().trim();
                        body=latest.getText();
                    }
                    source=prefix+sender;
                    if(!allowed.contains(source))return;
                    s=body.toString();
                }else{
                    // Never process an entire SMS thread as a generic bank notification.
                    if(source.equals(android.provider.Telephony.Sms.getDefaultSmsPackage(this)) ||
                       Notification.CATEGORY_MESSAGE.equals(n.category) || n.extras.containsKey(Notification.EXTRA_MESSAGES))return;
                    String content=expanded.length()>body.length()?expanded.toString():body.toString();
                    s=content.contains(title)?content:title.toString()+"\n"+content;
                }
                if(s.matches("(?isu).*\\b(otp|pin|passcode|potvrdu|verifikacioni|aktivacioni|3ds|security|password|verification|verifikacija|jednokratn[a-z]*|cvv2?|cvc2?|password|lozinka|kod|code|token|šifra|sifra)\\b.*")
                    ||!s.matches("(?isu).*(rsd|eur|usd|chf|gbp|€|£|[$]|kartic|card|plać|placanj|payment|transakc|refund|uplata|isplata|odliv|stanje|balance|purchase|transfer|withdraw).*"))return;
                s=s.replaceAll("(?:[0-9][ .-]?){12,19}","[redacted]");
                if(s.length()>4096)return;
                String key=hash(sb.getKey()),id=hash(key+"|"+sb.getPostTime()+"|"+s);
                JSONObject obj=new JSONObject().put("id",id).put("key",key).put("source",source).put("time",sb.getPostTime()).put("text",s);
                Cipher cipher=Cipher.getInstance("AES/GCM/NoPadding");
                cipher.init(Cipher.ENCRYPT_MODE,key());
                cipher.updateAAD(id.getBytes("UTF-8"));
                byte[] payload=cipher.doFinal(obj.toString().getBytes("UTF-8"));
                try(SQLiteDatabase db=queue(this)){
                    db.execSQL("INSERT OR IGNORE INTO events VALUES(?,?,?,?)",new Object[]{id,sb.getPostTime(),cipher.getIV(),payload});
                }
            }catch(Exception error){p.edit().putBoolean("error",true).apply();}
        }
    }
    static synchronized String read(Context c,String ack)throws Exception{
        JSONArray rows=new JSONArray();
        try(SQLiteDatabase db=queue(c)){
            if(ack!=null){
                if(ack.equals("*"))db.delete("events",null,null);
                else db.delete("events","id=?",new String[]{ack});
            }else try(Cursor cur=db.rawQuery("SELECT id,iv,body FROM events ORDER BY ts,rowid LIMIT 25",null)){
                while(cur.moveToNext()){
                    Cipher cipher=Cipher.getInstance("AES/GCM/NoPadding");
                    cipher.init(Cipher.DECRYPT_MODE,key(),new GCMParameterSpec(128,cur.getBlob(1)));
                    cipher.updateAAD(cur.getString(0).getBytes("UTF-8"));
                    rows.put(new JSONObject(new String(cipher.doFinal(cur.getBlob(2)),"UTF-8")));
                }
            }
        }
        return rows.toString();
    }
}
