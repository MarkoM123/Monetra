package rs.monetra.personal;

import java.util.ArrayDeque;

/** Keep multiple taps during a lock challenge. No raw Intent or message is retained. */
final class PostingTaps {
    private final ArrayDeque<String> pending=new ArrayDeque<>();

    synchronized void accept(String action,String value){
        String target;
        if("rs.monetra.CENTER".equals(action)){
            target=value!=null&&value.matches("(?:b|r|card|s):[a-zA-Z0-9:_-]{1,145}")?":notice:"+value:":alerts";
        }else if("rs.monetra.SMS_REVIEW".equals(action)){
            target=value!=null&&value.matches("[a-zA-Z0-9+/]{43}=")?":receipt:"+value:":sms-review";
        }else if("rs.monetra.REVIEW".equals(action)&&value!=null&&value.matches("[a-zA-Z0-9-]{8,64}")){
            target=value;
        }else return;
        if(pending.contains(target))return;
        // The exported Activity can receive arbitrary intents. Bound navigation
        // requests, never the underlying receipts or the user's notification history.
        if(pending.size()>=64)pending.removeFirst();
        pending.addLast(target);
    }
    synchronized String take(){
        return pending.isEmpty()?"":pending.removeFirst();
    }
}
