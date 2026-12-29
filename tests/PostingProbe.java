package rs.monetra.personal.postingtest;

import android.app.*;
import android.content.*;
import android.database.DatabaseUtils;
import android.database.sqlite.SQLiteDatabase;
import android.os.*;
import android.service.notification.StatusBarNotification;
import java.lang.reflect.Method;
import java.util.*;

/** Disposable instrumentation only. No receiver, extra intent or test route in the shipping app. */
public final class PostingProbe extends Instrumentation {
    @Override public void onCreate(Bundle args){super.onCreate(args);start();}
    private static void check(boolean result,String label){if(!result)throw new AssertionError(label);}
    private static long count(Context c,String table){
        try(SQLiteDatabase db=c.openOrCreateDatabase("play-inbox-v2.db",0,null)){
            return DatabaseUtils.queryNumEntries(db,table);
        }
    }
    @Override public void onStart(){
        Bundle result=new Bundle();
        String stage="initialization";
        try{
            Context c=getTargetContext().getApplicationContext();
            String source="sms:direct:POSTED";
            SharedPreferences p=c.getSharedPreferences("play_monitor_v2",0);
            Class<?> capture=Class.forName("rs.monetra.personal.PlayCapture",true,c.getClassLoader());
            Method enqueue=capture.getDeclaredMethod("capture",Context.class,String.class,String.class,String.class,long.class,String.class);
            enqueue.setAccessible(true);
            String text="Placeno kart.br. 123456_0000 / 213 - MAXI 641 / NOVI BEOGRAD RS / RSD 329.96 / Raspolozivo: RSD 12,345.67";
            long time=System.currentTimeMillis();
            stage="capture";
            synchronized(capture){
                check(p.edit().putBoolean("sms_on",true).putInt("sms_consent",2)
                    .putStringSet("apps",Collections.singleton(source)).putBoolean("notifyDebit",true).commit(),"preferences");
                enqueue.invoke(null,c,"sms",source,"first",time,text);
                enqueue.invoke(null,c,"sms",source,"second",time+1,text.replace("329.96","128.75"));
                check(count(c,"events")==2,"two encrypted inputs");
                try(SQLiteDatabase db=c.openOrCreateDatabase("play-inbox-v2.db",0,null)){
                    check(DatabaseUtils.longForQuery(db,"SELECT count(*) FROM events WHERE length(iv)=12 AND instr(body,'MAXI')=0",null)==2,"encrypted");
                }
            }
            stage="job";
            long deadline=SystemClock.elapsedRealtime()+80000;
            while(SystemClock.elapsedRealtime()<deadline){
                synchronized(capture){if(count(c,"completed")==2)break;}
                SystemClock.sleep(500);
            }
            synchronized(capture){
                check(count(c,"events")==0&&count(c,"completed")==2&&p.getLong("lastProcessed",0)>=time,"ack");
                stage="replay";
                enqueue.invoke(null,c,"sms",source,"first",time,text);
                check(count(c,"events")==0&&count(c,"completed")==2,"replay");
            }
            result.putString("posting","PASS two encrypted receipts committed without Activity and replay blocked");
            stage="notifications";
            NotificationManager manager=c.getSystemService(NotificationManager.class);
            result.putString("state",p.getString("noticeState","unset"));
            result.putBoolean("enabled",manager.areNotificationsEnabled());
            try(SQLiteDatabase db=c.openOrCreateDatabase("play-inbox-v2.db",0,null)){
                result.putLong("distinctDestinations",DatabaseUtils.longForQuery(db,"SELECT COUNT(DISTINCT notice) FROM completed",null));
            }
            Set<String> tags=new HashSet<>();
            Set<PendingIntent> taps=new HashSet<>();
            for(int retry=0;retry<30&&taps.size()<2;retry++){
                SystemClock.sleep(400);
                taps.clear();
                tags.clear();
                StatusBarNotification[] active=manager.getActiveNotifications();
                result.putInt("active",active.length);
                for(StatusBarNotification sb:active){
                    Notification n=sb.getNotification();
                    if(!"sms-debit-review".equals(n.getChannelId()))continue;
                    if((n.flags&Notification.FLAG_GROUP_SUMMARY)!=0)continue;
                    tags.add(sb.getTag());
                    result.putInt("visibility",n.visibility);
                    check(n.visibility==Notification.VISIBILITY_SECRET&&n.contentIntent!=null,"privacy");
                    taps.add(n.contentIntent);
                }
            }
            result.putInt("tapCount",taps.size());
            result.putInt("tagCount",tags.size());
            check(tags.size()==2&&taps.size()==2,"separate pending intents");
            result.putString("result","PASS posting without Activity, two encrypted receipts, replay and separate private alerts");
            finish(Activity.RESULT_OK,result);
        }catch(Throwable t){
            result.putString("failure",stage+" "+t.getClass().getSimpleName()+(t instanceof AssertionError?" "+t.getMessage():""));
            finish(Activity.RESULT_CANCELED,result);
        }
    }
}
