package rs.monetra.personal;

import android.content.Context;
import android.content.SharedPreferences;
import android.database.Cursor;
import android.database.DatabaseUtils;
import android.database.sqlite.SQLiteDatabase;
import java.security.Key;
import java.util.*;
import javax.crypto.Cipher;
import javax.crypto.spec.GCMParameterSpec;
import org.json.*;

/**
 * All operations serialize on PlayCapture.class in the app process. The v2
 * ciphertext, key alias and AAD are unchanged. Only a ledger acknowledgement,
 * explicit clear or removal of access can remove a pending payload.
 */
final class PostingQueue {
    static final String EVENTS="CREATE TABLE IF NOT EXISTS events(id TEXT PRIMARY KEY,ts INTEGER,channel TEXT,source_hash TEXT,iv BLOB,body BLOB)";
    static final String COMPLETED="CREATE TABLE IF NOT EXISTS completed(id TEXT PRIMARY KEY,notice TEXT)";
    static final String RETRY="CREATE TABLE IF NOT EXISTS retry(id TEXT PRIMARY KEY,after_ms INTEGER,attempts INTEGER)";
    static final String CLEAN="CREATE TRIGGER IF NOT EXISTS clear_retry AFTER DELETE ON events BEGIN DELETE FROM retry WHERE id=OLD.id; END";
    static final String INSERT="INSERT OR IGNORE INTO events SELECT ?,?,?,?,?,? WHERE NOT EXISTS(SELECT 1 FROM completed WHERE id=?)";
    static final String SELECT="SELECT e.id,e.iv,e.body,e.channel,e.source_hash,r.attempts FROM events e LEFT JOIN retry r ON e.id=r.id WHERE e.channel IN (?,?) AND (r.after_ms IS NULL OR r.after_ms<=CAST(? AS INTEGER)) ORDER BY e.ts,e.rowid LIMIT 25";
    static final String DEFER="INSERT OR REPLACE INTO retry SELECT id,?,COALESCE((SELECT attempts FROM retry WHERE id=?),0)+1 FROM events WHERE id=?";
    static final String DONE="INSERT OR IGNORE INTO completed SELECT id,? FROM events WHERE id=?";
    static final String REMOVE="DELETE FROM events WHERE id=? AND EXISTS(SELECT 1 FROM completed WHERE id=?)";

    static SQLiteDatabase open(Context c){
        // SQLite's default corruption handler deletes the file. Preserve it for recovery.
        SQLiteDatabase db=c.openOrCreateDatabase("play-inbox-v2.db",0,null,
            damaged -> PlayCapture.prefs(c).edit().putBoolean("error",true).commit());
        try{
            if(db.getVersion()<1){
                db.beginTransaction();
                try{
                    db.execSQL(EVENTS);
                    db.execSQL(COMPLETED);
                    db.execSQL(RETRY);
                    db.execSQL(CLEAN);
                    db.execSQL("CREATE INDEX IF NOT EXISTS event_time ON events(ts)");
                    db.execSQL("CREATE INDEX IF NOT EXISTS notice_id ON completed(notice)");
                    db.setVersion(1);
                    db.setTransactionSuccessful();
                }finally{db.endTransaction();}
            }
            return db;
        }catch(RuntimeException e){db.close();throw e;}
    }
    static boolean pending(Context c){
        try(SQLiteDatabase db=open(c)){
            return DatabaseUtils.longForQuery(db,"SELECT EXISTS(SELECT 1 FROM events)",null)!=0;
        }
    }
    static JSONObject status(Context c,SharedPreferences p)throws JSONException{
        long count=0, oldest=0;
        try(SQLiteDatabase db=open(c);
            Cursor cur=db.rawQuery("SELECT count(*),min(ts) FROM events",null)){
            if(cur.moveToFirst()){count=cur.getLong(0);oldest=cur.getLong(1);}
        }catch(RuntimeException e){p.edit().putBoolean("error",true).apply();}
        boolean overdue=count>=500 || (count>0 && oldest<=System.currentTimeMillis()-86400000L*p.getInt("days",7));
        boolean failed=p.getBoolean("postingError",false);
        return new JSONObject().put("queued",count).put("overdue",overdue)
            .put("postingError",failed).put("error",failed||p.getBoolean("error",false))
            .put("postingFailures",p.getLong("postingFailures",0))
            .put("lastProcessed",p.getLong("lastProcessed",0)).put("lastFailure",p.getLong("lastFailure",0));
    }
    static void failure(Context c){
        SharedPreferences p=PlayCapture.prefs(c);
        boolean first=!p.getBoolean("postingError",false);
        p.edit().putBoolean("postingError",true).putLong("lastFailure",System.currentTimeMillis())
            .putLong("postingFailures",p.getLong("postingFailures",0)+1).commit();
        if(first)LocalAlerts.interrupted(c);
    }
    static void recovered(Context c){
        SharedPreferences p=PlayCapture.prefs(c);
        if(p.getBoolean("postingError",false)){
            p.edit().remove("postingError").apply();
            LocalAlerts.cancelFailure(c);
        }
    }
    static void defer(SQLiteDatabase db,String id){
        long tries=DatabaseUtils.longForQuery(db,"SELECT COALESCE((SELECT attempts FROM retry WHERE id=?),0)",new String[]{id});
        long next=System.currentTimeMillis()+(30000L << Math.min(tries,7));
        db.execSQL(DEFER,new Object[]{next,id,id});
    }
    static void defer(Context c,Set<String> ids){
        if(ids.isEmpty())return;
        try(SQLiteDatabase db=open(c)){
            for(String id:ids)defer(db,id);
        }
    }
    private static JSONObject decode(Cursor cur,Key key)throws Exception{
        String id=cur.getString(0);
        Cipher cipher=Cipher.getInstance("AES/GCM/NoPadding");
        cipher.init(Cipher.DECRYPT_MODE,key,new GCMParameterSpec(128,cur.getBlob(1)));
        cipher.updateAAD(id.getBytes("UTF-8"));
        JSONObject row=new JSONObject(new String(cipher.doFinal(cur.getBlob(2)),"UTF-8"));
        String source=row.getString("source");
        if(!id.equals(row.getString("id")) || !PlayCapturePolicy.source(cur.getString(3),source)
            || !PlayCapture.hash(source).equals(cur.getString(4)))throw new SecurityException();
        return row;
    }
    static JSONArray batch(Context c)throws Exception{
        SharedPreferences p=PlayCapture.prefs(c);
        boolean sms=PlayCapture.active(c,p,"sms"),push=PlayCapture.active(c,p,"push");
        JSONArray rows=new JSONArray();
        if(!sms&&!push)return rows;
        Set<String> selected=PlayCapture.sources(p);
        String[] args={sms?"sms":"",push?"push":"",String.valueOf(System.currentTimeMillis())};
        try(SQLiteDatabase db=open(c);Cursor cur=db.rawQuery(SELECT,args)){
            Key key=null;
            List<String> damaged=new ArrayList<>();
            while(cur.moveToNext()){
                // Retry previously failed batches one receipt at a time. One
                // malformed payload must not keep valid neighbours in backoff.
                boolean single=cur.getInt(5)>0;
                if(single&&rows.length()!=0)break;
                if(key==null)key=PlayCapture.key(false);
                try{
                    JSONObject row=decode(cur,key);
                    if(!selected.contains(row.getString("source")))throw new SecurityException();
                    rows.put(row);
                    if(single)break;
                }catch(Exception e){damaged.add(cur.getString(0));}
            }
            // Leave an unreadable receipt encrypted. Do not let it block other receipts.
            if(!damaged.isEmpty()){
                failure(c);
                for(String id:damaged)defer(db,id);
            }
        }
        return rows;
    }
    static boolean valid(Context c,Set<String> ids)throws Exception{
        if(ids.isEmpty()||ids.size()>25)return false;
        SharedPreferences p=PlayCapture.prefs(c);
        boolean sms=PlayCapture.active(c,p,"sms"),push=PlayCapture.active(c,p,"push");
        Set<String> hashes=new HashSet<>();
        for(String source:PlayCapture.sources(p))hashes.add(PlayCapture.hash(source));
        try(SQLiteDatabase db=open(c)){
            for(String id:ids){
                try(Cursor cur=db.rawQuery("SELECT channel,source_hash FROM events WHERE id=?",new String[]{id})){
                    if(!cur.moveToFirst()||!hashes.contains(cur.getString(1)))return false;
                    String channel=cur.getString(0);
                    if(!((sms&&"sms".equals(channel))||(push&&"push".equals(channel))))return false;
                }
            }
        }
        return true;
    }
    static void acknowledge(Context c,String id,String state,String notice,boolean allowPreview)throws Exception{
        if(id==null||!id.matches("[a-zA-Z0-9+/]{43}=")||notice==null||notice.length()>200||notice.isEmpty())
            throw new IllegalArgumentException();
        String token=PlayCapture.hash(notice);
        boolean notify;
        String text=null;
        try(SQLiteDatabase db=open(c)){
            db.beginTransaction();
            try{
                notify=DatabaseUtils.longForQuery(db,"SELECT EXISTS(SELECT 1 FROM completed WHERE notice=?)",new String[]{token})==0;
                try(Cursor cur=db.rawQuery("SELECT id,iv,body,channel,source_hash FROM events WHERE id=?",new String[]{id})){
                    if(!cur.moveToFirst())return; // cancelled, or a parallel consumer completed the same receipt
                    if(allowPreview&&notify&&!"private".equals(PlayCapture.prefs(c).getString("preview","private"))){
                        try{text=decode(cur,PlayCapture.key(false)).getString("text");}catch(Exception ignored){}
                    }
                }
                db.execSQL(DONE,new Object[]{token,id});
                db.execSQL(REMOVE,new Object[]{id,id});
                db.setTransactionSuccessful();
            }finally{db.endTransaction();}
            PlayCapture.prefs(c).edit().putLong("lastProcessed",System.currentTimeMillis()).apply();
            if(DatabaseUtils.longForQuery(db,"SELECT EXISTS(SELECT 1 FROM events)",null)==0)recovered(c);
        }
        if(notify)LocalAlerts.debit(c,false,id,text,state,allowPreview);
    }
}
