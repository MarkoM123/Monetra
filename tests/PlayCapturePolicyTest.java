package rs.monetra.personal;
import java.util.*;

public final class PlayCapturePolicyTest {
    static int checks;
    static void expect(boolean v,String name){if(!v)throw new AssertionError(name);checks++;}
    public static void main(String[] args){
        expect(PlayCapturePolicy.sanitize("Уплата 120 РСД код 123456")==null,"Cyrillic auth");
        expect("Uplata 120 RSD".equals(PlayCapturePolicy.sanitize("Уплата 120 РСД")),"Cyrillic deposit");
        for(int version:new int[]{0,1,2,3})
          for(boolean grant:new boolean[]{false,true})
            for(boolean on:new boolean[]{false,true})
              for(boolean selected:new boolean[]{false,true})
                expect(PlayCapturePolicy.canMonitor(version,grant,on,selected)==(version==PlayCapturePolicy.VERSION&&grant&&on&&selected),"consent gate");
        Set<String> bps=new HashSet<>(Arrays.asList("sms:direct:POSTED","sms:direct:PostEd","sms:direct:Postanska","sms:direct:POSTANSKA"));
        expect("sms:direct:POSTED".equals(PlayCapturePolicy.selectedSms("sms:direct:posted",bps)),"legacy BPŠ preset");
        expect(PlayCapturePolicy.selectedSms("sms:direct:posted",Collections.emptySet())==null,"unselected bank");
        expect(PlayCapturePolicy.selectedSms("sms:direct:posted",Collections.singleton("sms:direct:POSTED"))==null,"custom exact match");
        expect(PlayCapturePolicy.selectedSms("sms:direct:posted1",bps)==null,"suffix not allowed");
        expect(PlayCapturePolicy.selectedSms("sms:direct:pоsted",bps)==null,"non ASCII lookalike");
        expect(PlayCapturePolicy.accountDebit(PlayCapturePolicy.sanitize("Evidentiran je odliv sa racuna ............ u iznosu od 700 dinara")),"posted account debit");
        expect(!PlayCapturePolicy.accountDebit(PlayCapturePolicy.sanitize("PIN 1234 Evidentiran je odliv sa racuna u iznosu od 700 dinara")),"no sensitive notification");
        expect(PlayCapturePolicy.sanitize("Trenutno raspolozivo: 1.234,56 RSD 0,00 EUR .")!=null,"balance-only SMS");
        String debitExample=PlayCapturePolicy.sanitize("Evidentiran je odliv sa racuna 111111111111111111 u iznosu od 123.456,00 RSD. Raspolozivo stanje: 345.678,90 RSD.");
        expect(debitExample!=null && debitExample.contains("[redacted]") && !debitExample.contains("111111") && debitExample.contains("123.456,00 RSD"),"BPŠ synthetic account masked, amount retained");
        String sms=PlayCapturePolicy.smsSource(" YettelBank ");
        expect("sms:direct:YettelBank".equals(sms),"normalization");
        expect(PlayCapturePolicy.validSmsSource(sms),"exact selected sender");
        expect(!PlayCapturePolicy.validSmsSource("sms:messages:YettelBank"),"old notification SMS route rejected");
        expect(PlayCapturePolicy.smsSource("bank\nother")==null,"sender control character");
        expect(PlayCapturePolicy.smsSource("")==null,"empty sender");
        expect(PlayCapturePolicy.source("sms",sms)&&!PlayCapturePolicy.source("push",sms),"independent sources");
        expect(PlayCapturePolicy.canReceiveSms("android.provider.Telephony.SMS_RECEIVED",true),"new SMS broadcast");
        expect(!PlayCapturePolicy.canReceiveSms("android.provider.Telephony.SMS_DELIVER",true),"not default SMS handler");
        expect(!PlayCapturePolicy.canReceiveSms("android.provider.Telephony.SMS_RECEIVED",false),"inactive SMS denied");
        Set<String> apps=new HashSet<>(Arrays.asList("rs.yettelbank.app","rs.asseco.android.ae.bps","com.google.android.apps.messaging"));
        expect(PlayCapturePolicy.canReceivePush("rs.yettelbank.app",true,apps,false,false,false),"selected bank");
        expect(!PlayCapturePolicy.canReceivePush("com.google.android.apps.messaging",true,apps,false,false,false),"SMS app even if selected");
        expect(!PlayCapturePolicy.canReceivePush("rs.yettelbank.app",true,apps,false,false,true),"message style excluded");
        expect(!PlayCapturePolicy.canReceivePush("rs.yettelbank.app",true,apps,true,false,false),"secret excluded");
        expect(!PlayCapturePolicy.canReceivePush("rs.yettelbank.app",true,apps,false,true,false),"summary excluded");
        expect(!PlayCapturePolicy.canReceivePush("rs.yettelbank.app",true,Collections.emptySet(),false,false,false),"unselected denied");
        expect(!PlayCapturePolicy.canReceivePush("rs.yettelbank.app",false,apps,false,false,false),"inactive denied");
        expect(PlayCapturePolicy.sanitize("Karticom ****1234 iznos 338 RSD Maxi trenutno raspolozivo 7400 RSD")!=null,"Yettel example");
        expect(PlayCapturePolicy.sanitize("Evidentiran je odliv sa racuna u iznosu od 1500 RSD")!=null,"BPS example");
        expect(PlayCapturePolicy.sanitize("OTP kod 123456 za karticu 200 RSD")==null,"OTP no capture");
        expect(PlayCapturePolicy.sanitize("Kupovina 1234 5678 9012 3456 payment 137 RSD").contains("[redacted]"),"PAN masking");
        expect(PlayCapturePolicy.sanitize("Vidimo se u 10")==null,"unrelated text");
        expect(PlayCapturePolicy.sanitize("RSD EUR 200")==null,"currency alone not enough");
        String posted="Placeno kart.br. 123456_0000 / 213 - MAXI 641 / NOVI BEOGRAD RS / RSD 329.96 / Raspolozivo: RSD 12,345.67";
        String sanitized=PlayCapturePolicy.sanitize(posted);
        expect(sanitized!=null&&sanitized.contains("****0000")&&!sanitized.contains("123456"),"POSTED card captured and masked");
        expect(PlayCapturePolicy.sanitize("OTP "+posted)==null,"POSTED OTP rejected");
        Set<String> yettel=new HashSet<>(Arrays.asList("sms:direct:YettelBank","sms:direct:Yettel Bank","sms:direct:YETTELBANK"));
        expect("sms:direct:YettelBank".equals(PlayCapturePolicy.selectedSms("sms:direct:Yettel.Bank",yettel)),"legacy selected Yettel preset receives dotted sender");
        expect(PlayCapturePolicy.selectedSms("sms:direct:Yettel.Bank",Collections.emptySet())==null,"unselected Yettel rejected");
        expect(PlayCapturePolicy.selectedSms("sms:direct:Yettel.Bank.fake",yettel)==null,"lookalike rejected");
        expect("sms:direct:Yettel.Bank".equals(PlayCapturePolicy.selectedSms("sms:direct:Yettel.Bank",Collections.singleton("sms:direct:Yettel.Bank"))),"explicit dotted sender");
        String masked=PlayCapturePolicy.sanitize("Karticom 1111****9876, iznos: 1,234.56 RSD, 01.01.2026, 214 - TEMPO 001 BEOGRAD . Trenutno raspolozivo: 8.765,44 RSD 0,00 EUR .");
        expect(masked!=null&&masked.contains("****9876")&&!masked.contains("1111"),"Yettel suffix only");
        expect(PlayCapturePolicy.sanitize("Na tvoj tekuci racun je uplaceno 2,500.00 RSD. Trenutno raspolozivo stanje je: 10,000.00 RSD.")!=null,"incoming payment captured");
        expect(PlayCapturePolicy.sanitize("OTP Na tvoj tekuci racun je uplaceno 2500 RSD")==null,"Yettel auth blocked");
        String intesa=PlayCapturePolicy.sanitize("POTROSNJA po kartici 111111******9876 Iznos 5,99 EUR Datum 01.01.2026 Trgovac Spotify*TEST Stockholm SE Raspolozivo 19.200,00 RSD br.odobr: 111111222222");
        expect(intesa!=null&&intesa.contains("****9876")&&!intesa.contains("111111")&&intesa.contains("[redacted]"),"Intesa sender-neutral format masked");
        expect(PlayCapturePolicy.bankApp("hr.asseco.android.intesa.isbd.bib"),"Intesa app selectable");
        expect(!PlayCapturePolicy.bankApp("hr.asseco.android.intesa.isbd.bib.fake"),"lookalike excluded");
        String cyr=PlayCapturePolicy.sanitize("Плаћено карт.бр. 123456_6789 / 12 - МАКСИ / НОВИ БЕОГРАД / РСД 1.500,50 / Расположиво: РСД 3.990,00");
        expect(cyr!=null && cyr.contains("****6789") && cyr.contains("RSD 1.500,50") && !cyr.contains("123456"),"Cyrillic receipt and masking");
        expect(PlayCapturePolicy.sanitize("Шифра 4421 за картицу, износ 800 РСД")==null,"Cyrillic credentials are not receipts");
        expect(PlayCapturePolicy.sanitize("Једнократна лозинка за плаћање 450 РСД")==null,"Cyrillic OTP");
        expect(PlayCapturePolicy.sanitize("Картицом 1111****9876, износ: 550 РСД. Расположиво: 950 РСД").contains("Karticom ****9876"),"Yettel Cyrillic mask");
        expect(PlayCapturePolicy.accountDebit(PlayCapturePolicy.sanitize("Евидентиран је одлив са рачуна у износу од 1500 динара")),"BPŠ Cyrillic debit");
        expect(PlayCapturePolicy.selectedSms("sms:direct:ПОСТЕД",Collections.singleton("sms:direct:POSTED"))==null,"sender identity never translated");
        for(String body:new String[]{"Пренос 2500 РСД","Podizanje gotovine 2500 RSD","Deposit EUR 55.50","Account debited EUR 55.50","Isplata 3300 RSD"})
            expect(PlayCapturePolicy.sanitize(body)!=null,"transaction signal");
        expect(PlayCapturePolicy.sanitize("Верификациони код 123456 за пренос 7500 РСД")==null,"no transfer codes");
        expect(PlayCapturePolicy.sanitize("Yettel Bank\nKarticom 0000****1234 iznos 338 RSD Maxi trenutno raspoloživo 48.500 RSD").startsWith("Yettel Bank\nKarticom ****1234"),"masked bank header");
        System.out.println("Play capture policy: "+checks+" checks passed");
    }
}
