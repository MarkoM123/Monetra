package rs.monetra.personal;

import android.app.Notification;
import android.content.SharedPreferences;
import android.service.notification.*;

/** Play push only. No SMS app, message-style notification or SMS fallback. */
public final class BankListener extends NotificationListenerService {
    static volatile boolean connected;
    @Override public void onListenerConnected(){
        connected=true;
        PostingJob.recover(this);
    }
    @Override public void onListenerDisconnected(){
        connected=false;
        synchronized(PlayCapture.class){
            SharedPreferences p=PlayCapture.prefs(this);
            if(PlayCapture.active(this,p,PlayCapturePolicy.PUSH) ||
                (android.os.Build.VERSION.SDK_INT==26&&PlayCapture.consented(p,"push")&&p.getBoolean("push_on",false))){
                try{requestRebind(new android.content.ComponentName(this,BankListener.class));}
                catch(RuntimeException ignored){/* Listener status remains disconnected until Android rebinds. */}
            }
        }
    }
    @Override public void onNotificationPosted(StatusBarNotification sb){
        if(sb==null)return;
        synchronized(PlayCapture.class){
            SharedPreferences p=PlayCapture.prefs(this);
            String source=sb.getPackageName();
            // Reject anything other than the reviewed bank packages before inspecting any payload.
            if(!PlayCapturePolicy.bankApp(source)||!PlayCapture.sources(p).contains(source))return;
            try{
                if(!PlayCapture.active(this,p,PlayCapturePolicy.PUSH))return;
                Notification n=sb.getNotification();
                if(n==null||n.extras==null)return;
                boolean messaging=Notification.CATEGORY_MESSAGE.equals(n.category)||n.extras.containsKey(Notification.EXTRA_MESSAGES);
                if(!PlayCapturePolicy.canReceivePush(source,true,PlayCapture.sources(p),n.visibility==Notification.VISIBILITY_SECRET,
                    (n.flags&Notification.FLAG_GROUP_SUMMARY)!=0,messaging))return;
                CharSequence title=n.extras.getCharSequence(Notification.EXTRA_TITLE,"");
                CharSequence body=n.extras.getCharSequence(Notification.EXTRA_TEXT,"");
                CharSequence expanded=n.extras.getCharSequence(Notification.EXTRA_BIG_TEXT,"");
                if(title==null)title="";
                if(body==null)body="";
                if(expanded==null)expanded="";
                String content=expanded.length()>body.length()?expanded.toString():body.toString();
                // Only an exact prefix is redundant. Never discard a negative status
                // merely because a matching substring appears later in the body.
                String text=content.startsWith(title.toString())?content:title+"\n"+content;
                PlayCapture.capture(this,PlayCapturePolicy.PUSH,source,sb.getKey(),sb.getPostTime(),text);
            }catch(Exception e){PlayCapture.captureError(this);}
        }
    }
}
