package rs.monetra.personal;

import java.util.*;
import java.util.regex.Pattern;

/** Pure rules shared by the release's two capture paths and synthetic tests. */
final class PlayCapturePolicy {
    static final int VERSION = 2;
    static final String SMS = "sms", PUSH = "push", SMS_PREFIX = "sms:direct:";
    static final Set<String> BANKS = Collections.unmodifiableSet(new HashSet<>(Arrays.asList(
        "rs.yettelbank.app", "rs.asseco.android.ae.bps", "hr.asseco.android.intesa.isbd.bib", "rs.Raiffeisen.mobile", "hr.asseco.android.jimba.mUCI.rs", "eu.newfrontier.iBanking.mobile.AIK.Retail", "hr.asseco.android.jimba.KomBank", "eu.newfrontier.iBanking.mobile.SOG.Retail")));
    private static final Pattern AUTH = Pattern.compile("(?isu)\\b(otp|pin|passcode|potvrdu|verifikacioni|aktivacioni|3ds|security|password|verification|verifikacija|jednokratn[a-z]*|cvv2?|cvc2?|lozinka|kod|code|token|šifra|sifra|lozinku|autentifikacij[a-z]*|authentication)\\b");
    private static final Pattern TX = Pattern.compile("(?isu)(provizij|naknad|storno|povra|bankomat|kartic|card|plać|placeno|placanj|payment|transakc|refund|uplata|upla[ćc]eno|isplata|odliv|priliv|raspolo[žz]ivo|stanje|balance|purchase|transfer|prenos|prebač|prebac|podizanje|deposit|credited|debited|withdraw|zadužen|zaduzen|odobren|evidentiran)");
    private static final Pattern DIGIT = Pattern.compile("[0-9]");
    private static final Pattern LONG_DIGITS = Pattern.compile("(?<![0-9])(?:[0-9][ .-]?){12,}(?![0-9])");
    static boolean channel(String channel){return SMS.equals(channel)||PUSH.equals(channel);}
    static boolean canMonitor(int consent,boolean permission,boolean enabled,boolean hasSources){
        return consent==VERSION && permission && enabled && hasSources;
    }
    static boolean bankApp(String pkg){return pkg!=null && BANKS.contains(pkg);}
    static String smsSource(String sender){
        if(sender==null)return null;
        String s=sender.trim();
        if(s.isEmpty()||s.length()>80)return null;
        for(int i=0;i<s.length();i++)
            if(Character.isISOControl(s.charAt(i))||Character.getType(s.charAt(i))==Character.FORMAT)return null;
        return SMS_PREFIX+s;
    }
    // Only the explicitly selected BPŠ preset permits ASCII case variants of POSTED.
    // Preserve the exact configured key for queue reads, revocation and existing links.
    static boolean yettelSource(String source){
        return Arrays.asList(SMS_PREFIX+"YettelBank",SMS_PREFIX+"Yettel Bank",SMS_PREFIX+"YETTELBANK",SMS_PREFIX+"Yettel.Bank").contains(source);
    }
    static String selectedSms(String source,Set<String> selected){
        if(!validSmsSource(source))return null;
        // Existing explicit Yettel preset includes all three legacy aliases.
        // Recognize the confirmed dotted sender without silently enabling a different bank.
        if(yettelSource(source) && selected.contains(SMS_PREFIX+"YettelBank")
            && selected.contains(SMS_PREFIX+"Yettel Bank") && selected.contains(SMS_PREFIX+"YETTELBANK"))return SMS_PREFIX+"YettelBank";
        if(selected.contains(source))return source;
        if(source.matches("sms:direct:[pP][oO][sS][tT][eE][dD]") && selected.contains(SMS_PREFIX+"POSTED")
            && selected.contains(SMS_PREFIX+"PostEd") && selected.contains(SMS_PREFIX+"Postanska")
            && selected.contains(SMS_PREFIX+"POSTANSKA"))return SMS_PREFIX+"POSTED";
        return null;
    }
    static boolean accountDebit(String text){
        return text!=null && Pattern.compile("(?iu)\\bevidentiran\\s+je\\s+odliv\\s+sa\\s+ra[čc]una\\b").matcher(text).find();
    }
    static boolean validSmsSource(String source){
        return source!=null && source.startsWith(SMS_PREFIX) &&
            source.equals(smsSource(source.substring(SMS_PREFIX.length())));
    }
    static boolean source(String channel,String source){
        return SMS.equals(channel)?validSmsSource(source):PUSH.equals(channel)&&bankApp(source);
    }
    static boolean canReceiveSms(String action, boolean active){
        return active && "android.provider.Telephony.SMS_RECEIVED".equals(action);
    }
    static boolean canReceivePush(String pkg,boolean active,Set<String> allowed,boolean secret,boolean summary,boolean messaging){
        return active && bankApp(pkg) && allowed.contains(pkg) && !secret && !summary && !messaging;
    }
    private static String latin(String s){
        String letters="абвгдђежзијклљмнњопрстћуфхцчџш";
        String[] latin="a b v g d đ e ž z i j k l lj m n nj o p r s t ć u f h c č dž š".split(" ");
        StringBuilder b=new StringBuilder();
        for(char ch:s.toCharArray()){
            int i=letters.indexOf(Character.toLowerCase(ch));
            if(i<0)b.append(ch);else b.append(Character.isUpperCase(ch)?latin[i].toUpperCase(Locale.ROOT):latin[i]);
        }
        return b.toString();
    }
    static String sanitize(String text){
        if(text==null||text.length()>4096)return null;
        // Normalize only the body, never the verified sender or app ID.
        text=latin(java.text.Normalizer.normalize(text,java.text.Normalizer.Form.NFKC))
            .replaceAll("[\\u200B-\\u200F\\u202A-\\u202E\\u2060\\u2066-\\u2069\\uFEFF]","")
            .replace('−','-').replaceAll("[ \\t]+"," ");
        if(text.length()>4096)return null;
        // Fold marks for this check so word boundaries include an initial Š on all runtimes.
        String authText=java.text.Normalizer.normalize(text,java.text.Normalizer.Form.NFD).replaceAll("\\p{M}+","");
        if(AUTH.matcher(text).find()||AUTH.matcher(authText).find()||
            !TX.matcher(text).find()||!DIGIT.matcher(text).find())return null;
        // Keep only the final four digits from the BPŠ card identifier.
        String masked=text.replaceAll("(?iu)(kart\\.br\\.\\s*)[0-9]{6}_([0-9]{4})\\b","$1****$2");
        masked=masked.replaceAll("(?iu)(karticom\\s+)[0-9]{4}\\*{4}([0-9]{4})\\b","$1****$2");
        masked=masked.replaceAll("(?iu)(po kartici\\s*)[0-9]{6}\\*{4,6}([0-9]{4})\\b","$1****$2");
        masked=masked.replaceAll("(?iu)(br\\.odobr:\\s*)[0-9]{6,12}\\b","$1[redacted]");
        return LONG_DIGITS.matcher(masked).replaceAll("[redacted]");
    }
}
