package rs.monetra.personal;

import android.content.*;
import android.provider.Telephony;
import android.telephony.SmsMessage;

/** RECEIVE_SMS only: newly received SMS broadcasts, never an inbox query. */
public final class BankSmsReceiver extends BroadcastReceiver {
    @Override public void onReceive(Context c,Intent intent){
        synchronized(PlayCapture.class){
            SharedPreferences p=PlayCapture.prefs(c);
            if(intent==null||!PlayCapturePolicy.canReceiveSms(intent.getAction(),PlayCapture.active(c,p,PlayCapturePolicy.SMS)))return;
            try{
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
            }catch(Exception e){p.edit().putBoolean("error",true).apply();PlayCapture.countSms(p,"smsErrors");}
        }
    }
}
