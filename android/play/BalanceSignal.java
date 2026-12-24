package rs.monetra.personal;

import java.util.regex.*;
import java.math.BigDecimal;

/** Conservative shortlist for a prompt. Never use this as an accounting entry. */
final class BalanceSignal {
    private static final Pattern CARD=Pattern.compile("(?iu)(?:kartic[a-z]*|card)\\s*[:#]?\\s*[*x•]{2,}\\s*(\\d{4})\\b");
    private static final Pattern AMOUNT=Pattern.compile("(?iu)\\biznos(?:u)?\\s*[:=]?\\s*(\\d{1,10}(?:[,.]\\d{1,2})?)\\s*(?:RSD|DIN)\\b");
    private static final Pattern BALANCE=Pattern.compile("(?iu)\\b(?:raspolo[žz]ivo(?: stanje)?|available balance)\\s*[:=]?\\s*(-?\\d{1,11}(?:[,.]\\d{1,2})?)\\s*(?:RSD|DIN)[.!]?\\s*$");
    private static final Pattern SKIP=Pattern.compile("(?iu)odbij|rezerv|pending|fail|declin|povra|refund|storno|priliv|uplata|depozit|odobrenje|reversal|\\botp\\b|\\bkod\\b|\\bpin\\b");
    final long amount,bank;
    final String last;
    private BalanceSignal(String card,long paid,long actual){last=card;amount=paid;bank=actual;}
    private static long minor(String s){return new BigDecimal(s.replace(',','.')).movePointRight(2).longValueExact();}
    static BalanceSignal parse(String text){
        if(SKIP.matcher(text).find())return null;
        Matcher c=CARD.matcher(text),a=AMOUNT.matcher(text),b=BALANCE.matcher(text);
        if(!c.find()||!b.find())return null;
        String last=c.group(1);
        boolean paid=a.find();
        if(!paid&&!text.substring(c.end()).trim().matches("(?iu)^(trenutno )?(raspolo[žz]ivo|available balance).*"))return null;
        long amount=paid?minor(a.group(1)):0;
        if(c.find()||a.find())return null;
        return new BalanceSignal(last,amount,minor(b.group(1)));
    }
    boolean mismatch(long ledger,long tolerance){return Math.abs(bank-(ledger-amount))>tolerance;}
}
