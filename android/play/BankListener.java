package rs.monetra.personal;

import android.app.Notification;
import android.content.SharedPreferences;
import android.service.notification.*;

/** Play push only. No SMS app, message-style notification or SMS fallback. */
public final class BankListener extends NotificationListenerService {
    static volatile boolean connected;
    @Override public void onListenerConnected(){connected=true;}
    @Override public void onListenerDisconnected(){
        connected=false;
        synchronized(PlayCapture.class){PlayCapture.active(this,PlayCapture.prefs(this),PlayCapturePolicy.PUSH);}
    }
    @Override public void onNotificationPosted(StatusBarNotification sb){
        if(sb==null)return;
        synchronized(PlayCapture.class){
            SharedPreferences p=PlayCapture.prefs(this);
            String source=sb.getPackageName();
            // Reject anything other than the reviewed bank packages before inspecting any payload.
            if(!PlayCapturePolicy.bankApp(source)||!PlayCapture.sources(p).contains(source)
                ||!PlayCapture.active(this,p,PlayCapturePolicy.PUSH))return;
            try{
                Notification n=sb.getNotification();
                if(n==null||n.extras==null)return;
                boolean messaging=Notification.CATEGORY_MESSAGE.equals(n.category)||n.extras.containsKey(Notification.EXTRA_MESSAGES);
                if(!PlayCapturePolicy.canReceivePush(source,true,PlayCapture.sources(p),n.visibility==Notification.VISIBILITY_SECRET,
                    (n.flags&Notification.FLAG_GROUP_SUMMARY)!=0,messaging))return;
                CharSequence title=n.extras.getCharSequence(Notification.EXTRA_TITLE,"");
                CharSequence body=n.extras.getCharSequence(Notification.EXTRA_TEXT,"");
                CharSequence expanded=n.extras.getCharSequence(Notification.EXTRA_BIG_TEXT,"");
                String content=expanded.length()>body.length()?expanded.toString():body.toString();
                String text=content.contains(title)?content:title+"\n"+content;
                PlayCapture.capture(this,PlayCapturePolicy.PUSH,source,sb.getKey(),sb.getPostTime(),text);
            }catch(Exception e){p.edit().putBoolean("error",true).apply();}
        }
    }
}
