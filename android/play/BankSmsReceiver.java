package rs.monetra.personal;

import android.content.*;
import android.provider.Telephony;
import android.telephony.SmsMessage;
import java.util.concurrent.Executor;
import java.util.concurrent.Executors;

/** RECEIVE_SMS only: newly received SMS broadcasts, never an inbox query. */
public final class BankSmsReceiver extends BroadcastReceiver {
    private static final Executor CAPTURE=Executors.newSingleThreadExecutor();
    @Override public void onReceive(Context c,Intent intent){
        if(intent==null||!PlayCapturePolicy.canReceiveSms(intent.getAction(),true))return;
        // Keep the broadcast alive through the encrypted insert, off the UI thread.
        Context app=c.getApplicationContext();
        PendingResult pending=goAsync();
        CAPTURE.execute(()->{
            try{receive(app,intent);}
            finally{pending.finish();}
        });
    }
    private void receive(Context c,Intent intent){
        synchronized(PlayCapture.class){
            SharedPreferences p=PlayCapture.prefs(c);
            try{
                if(!PlayCapture.active(c,p,PlayCapturePolicy.SMS))return;
                SmsMessage[] parts=Telephony.Sms.Intents.getMessagesFromIntent(intent);
                if(parts==null||parts.length==0||parts.length>20||parts[0]==null)return;
                String source=PlayCapturePolicy.smsSource(parts[0].getOriginatingAddress());
                String selected=PlayCapturePolicy.selectedSms(source,PlayCapture.sources(p));
                if(selected==null)return;
                // Verify every part is from the exact configured sender before reading any body.
                for(SmsMessage part:parts)
                    if(part==null||!source.equals(PlayCapturePolicy.smsSource(part.getOriginatingAddress())))return;
                StringBuilder text=new StringBuilder();
                for(SmsMessage part:parts){
                    String body=part.getMessageBody();
                    if(body==null||body.length()+text.length()>4096)return;
                    text.append(body);
                }
                long sent=parts[0].getTimestampMillis();
                // The SMS timestamp contributes to event identity; the ledger uses local receive time.
                PlayCapture.capture(c,PlayCapturePolicy.SMS,selected,String.valueOf(sent),sent,text.toString());
            }catch(Exception e){PlayCapture.countSms(p,"smsErrors");PlayCapture.captureError(c);}
        }
    }
}
