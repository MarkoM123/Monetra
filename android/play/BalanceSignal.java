package rs.monetra.personal;

import java.util.regex.*;
import java.math.BigDecimal;

/** Conservative shortlist for a prompt. Never use this as an accounting entry. */
final class BalanceSignal {
    private static final Pattern CARD=Pattern.compile("(?iu)(?:kartic[a-z]*|card)\\s*[:#]?\\s*[*x•]{2,}\\s*(\\d{4})\\b");
    private static final Pattern AMOUNT=Pattern.compile("(?iu)\\biznos(?:u)?\\s*[:=]?\\s*(\\d{1,10}(?:[,.]\\d{1,2})?)\\s*(?:RSD|DIN)\\b");
    private static final Pattern BALANCE=Pattern.compile("(?iu)\\b(?:raspolo[žz]ivo(?: stanje)?|available balance)\\s*[:=]?\\s*(-?\\d{1,11}(?:[,.]\\d{1,2})?)\\s*(?:RSD|DIN)[.!]?\\s*$");
    private static final Pattern SKIP=Pattern.compile("(?iu)odbij|rezerv|pending|fail|declin|povra|refund|storno|priliv|uplata|depozit|odobrenje|reversal|\\botp\\b|\\bkod\\b|\\bpin\\b");
    private static final Pattern POSTED=Pattern.compile("(?iu)^pla[ćc]eno kart\\.br\\. \\*{4}(\\d{4})\\s*[/\\n]+\\s*\\d{1,5} - ([^/\\n]{1,80})\\s*[/\\n]+\\s*([^/\\n]{1,80})\\s*[/\\n]+\\s*RSD (\\d+(?:[.,]\\d+)*)\\s*[/\\n]+\\s*raspolo[žz]ivo:\\s*RSD (-?\\d+(?:[.,]\\d+)*)[.!]?\\s*$");
    private static final Pattern YETTEL=Pattern.compile("(?iu)^karticom \\*{4}(\\d{4}),\\s*iznos:\\s*(\\d+(?:[.,]\\d+)*) RSD,\\s*(\\d{2}\\.\\d{2}\\.\\d{4}),\\s*\\d{1,5} - (.{1,100}?)\\s*\\.\\s*trenutno raspolo[žz]ivo:\\s*(-?\\d+(?:[.,]\\d+)*) RSD(?:\\s+(-?\\d+(?:[.,]\\d+)*) EUR)?\\s*[.!]?\\s*$");
    private static final Pattern INCOMING=Pattern.compile("(?iu)^na tvoj teku[ćc]i ra[čc]un je upla[ćc]eno (\\d+(?:[.,]\\d+)*) RSD\\.\\s*trenutno raspolo[žz]ivo stanje je:\\s*(-?\\d+(?:[.,]\\d+)*) RSD[.!]?\\s*$");
    private static final Pattern BP_CREDIT=Pattern.compile("(?iu)^evidentiran je priliv na ra[čc]una? (?:\\[redacted\\]|[.*Xx]+) u iznosu od (\\d+(?:[.,]\\d+)*) RSD\\.? raspolo[žz]ivo stanje:\\s*(-?\\d+(?:[.,]\\d+)*) RSD[.!]?$");
    private static final Pattern BP_DEBIT=Pattern.compile("(?iu)^evidentiran je odliv sa ra[čc]una(?:\\s+[^\\n]{0,70}?)?\\s+u iznosu od (\\d+(?:[.,]\\d+)*) (?:RSD|dinara|din)\\.?\\s*(?:trenutno )?raspolo[žz]ivo(?: stanje)?\\s*(?:je\\s*)?[:=]?\\s*(-?\\d+(?:[.,]\\d+)*) (?:RSD|dinara|din)[.!]?\\s*$");
    private static final Pattern ONLY_BALANCE=Pattern.compile("(?iu)^(?:trenutno )?(?:raspolo[žz]ivo(?: stanje)?|stanje)\\s*(?:je\\s*)?[:=]?\\s*(-?\\d+(?:[.,]\\d+)*) (?:RSD|DIN)(?:\\s+-?\\d+(?:[.,]\\d+)* EUR)?\\s*[.!]?\\s*$");
    private static long localizedMinor(String s){
        if(s.matches("-?[1-9]\\d{0,2}(\\.\\d{3})+"))s=s.replace(".","");
        else if(s.matches("-?\\d{1,3}(\\.\\d{3})+,\\d{1,2}"))s=s.replace(".","");
        else if(s.matches("-?\\d{1,3}(,\\d{3})+\\.\\d{1,2}"))s=s.replace(",","");
        else if(!s.matches("-?\\d{1,11}([.,]\\d{1,2})?"))throw new NumberFormatException();
        long n=minor(s);
        if(n>99999999999999L||n< -99999999999999L)throw new NumberFormatException();
        return n;
    }
    final long amount,bank;
    final String last;
    private BalanceSignal(String card,long paid,long actual){last=card;amount=paid;bank=actual;}
    private static long minor(String s){return new BigDecimal(s.replace(',','.')).movePointRight(2).longValueExact();}
    static BalanceSignal parse(String text){
        text=java.text.Normalizer.normalize(text,java.text.Normalizer.Form.NFKC).replaceAll("[ \\t]+"," ");
        text=text.replaceAll("(?<![\\d.,])([1-9]\\d{0,2}) (\\d{3})(?=(?:,\\d{1,2})? (?:RSD|DIN)\\b)","$1$2")
                 .replaceAll("(RSD -?[1-9]\\d{0,2}) (\\d{3})(?=(?:,\\d{1,2})?(?:\\s|/|[.!]?$))","$1$2");
        String normalized=text.trim().replaceAll("\\s+"," ");
        // An account-level receipt normally does not identify a card. Negative paid means incoming funds.
        Matcher incoming=INCOMING.matcher(normalized), outgoing=BP_DEBIT.matcher(normalized), only=ONLY_BALANCE.matcher(normalized);
        try{
            Matcher credit=BP_CREDIT.matcher(normalized);
            if(credit.matches()){
                long paid=localizedMinor(credit.group(1));return paid>0?new BalanceSignal("",-paid,localizedMinor(credit.group(2))):null;
            }
            if(incoming.matches()){
                long paid=localizedMinor(incoming.group(1));return paid>0?new BalanceSignal("",-paid,localizedMinor(incoming.group(2))):null;
            }
            if(SKIP.matcher(text).find())return null;
            if(outgoing.matches()){
                long paid=localizedMinor(outgoing.group(1));return paid>0?new BalanceSignal("",paid,localizedMinor(outgoing.group(2))):null;
            }
            if(only.matches())return new BalanceSignal("",0,localizedMinor(only.group(1)));
        }catch(ArithmeticException|NumberFormatException e){return null;}
        Matcher yettel=YETTEL.matcher(text.trim().replaceAll("\\s+"," "));
        if(yettel.matches()){
            if(!yettel.group(3).equals(java.time.LocalDate.now().format(java.time.format.DateTimeFormatter.ofPattern("dd.MM.uuuu"))))return null;
            if(Pattern.compile("(?iu)\\b(?:naknada|fee|bankomat|atm|transfer|prenos|limit|primer|example|nije|token|code|password)\\b|https?:|\\d{6,}|\\[redacted\\]|[?]").matcher(yettel.group(4)).find())return null;
            try{
                long paid=localizedMinor(yettel.group(2)),bank=localizedMinor(yettel.group(5));
                if(yettel.group(6)!=null)localizedMinor(yettel.group(6));
                return paid>0?new BalanceSignal(yettel.group(1),paid,bank):null;
            }catch(ArithmeticException|NumberFormatException e){return null;}
        }
        Matcher posted=POSTED.matcher(text.trim());
        if(posted.matches()){
            if(Pattern.compile("(?iu)\\b(?:naknada|fee|bankomat|atm|transfer|prenos|limit|primer|example|nije|token|code|password)\\b|https?:|\\d{6,}|\\[redacted\\]|[?]").matcher(posted.group(2)+" "+posted.group(3)).find())return null;
            try{
                long paid=localizedMinor(posted.group(4)),bank=localizedMinor(posted.group(5));
                return paid>0?new BalanceSignal(posted.group(1),paid,bank):null;
            }catch(ArithmeticException|NumberFormatException e){return null;}
        }
        Matcher c=CARD.matcher(text),a=AMOUNT.matcher(text),b=BALANCE.matcher(text);
        if(!c.find()||!b.find())return null;
        String last=c.group(1);
        boolean paid=a.find();
        if(!paid&&!text.substring(c.end()).trim().matches("(?iu)^(trenutno )?(raspolo[žz]ivo|available balance).*"))return null;
        long amount=paid?minor(a.group(1)):0;
        if(c.find()||a.find())return null;
        return new BalanceSignal(last,amount,minor(b.group(1)));
    }
    static String preview(String mode,boolean sr,BalanceSignal signal){
        String hidden=sr?"Novo obaveštenje. Otvori Monetru.":"New notification. Open Monetra.";
        if(!"kind".equals(mode)&&!"amount".equals(mode))return hidden;
        if(signal==null||signal.amount==0)return sr?"Bankarska poruka za pregled.":"Bank message to review.";
        String kind=signal.amount<0?(sr?"Priliv":"Deposit"):(sr?"Odliv":"Debit");
        if(!"amount".equals(mode))return kind;
        java.util.Locale locale=sr?java.util.Locale.forLanguageTag("sr-Latn-RS"):java.util.Locale.UK;
        java.text.NumberFormat format=java.text.NumberFormat.getNumberInstance(locale);
        format.setMinimumFractionDigits(2);
        return kind+" · "+format.format(BigDecimal.valueOf(signal.amount,2).abs())+" RSD";
    }
    boolean mismatch(long ledger,long tolerance){return Math.abs(bank-(ledger-amount))>tolerance;}
}
