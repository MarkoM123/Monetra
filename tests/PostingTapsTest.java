package rs.monetra.personal;

import java.util.Collections;

public final class PostingTapsTest {
    public static void main(String[] args){
        PostingTaps taps=new PostingTaps();
        String first=String.join("",Collections.nCopies(43,"A"))+"=";
        String second=String.join("",Collections.nCopies(43,"B"))+"=";
        taps.accept("rs.monetra.SMS_REVIEW",first);
        taps.accept("rs.monetra.SMS_REVIEW",first);
        taps.accept("rs.monetra.SMS_REVIEW",second);
        taps.accept("rs.monetra.CENTER","r:next-123");
        taps.accept("rs.monetra.REVIEW","account-123");
        taps.accept("android.intent.action.VIEW",first);
        taps.accept("rs.monetra.REVIEW",":receipt:"+first);
        taps.accept("rs.monetra.CENTER","b:bad#target");
        taps.accept("rs.monetra.SMS_REVIEW",null);
        for(String expected:new String[]{":receipt:"+first,":receipt:"+second,":notice:r:next-123","account-123",":alerts",":sms-review",""})
            if(!expected.equals(taps.take()))throw new AssertionError("Wrong or lost notification destination");
        System.out.println("PASS two distinct receipts, replay, reminder, account and malformed taps");
    }
}
