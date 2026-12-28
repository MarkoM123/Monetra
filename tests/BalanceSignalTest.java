package rs.monetra.personal;
public class BalanceSignalTest {
    public static void main(String[] args){
        String p="Karticom ****1234 iznos 3500 RSD Maxi trenutno raspolozivo 174000 RSD";
        BalanceSignal s=BalanceSignal.parse(p);
        if(s==null||!s.mismatch(18000000,0)||s.mismatch(18000000,250000)||s.mismatch(17750000,0))throw new AssertionError();
        String posted="Placeno kart.br. ****0000 / 213 - MAXI 641 / NOVI BEOGRAD RS / RSD 329.96 / Raspolozivo: RSD 12,345.67";
        BalanceSignal b=BalanceSignal.parse(posted);
        if(b==null||b.amount!=32996||b.bank!=1234567||!b.last.equals("0000")||!b.mismatch(1300000,0)||b.mismatch(1267563,0))throw new AssertionError("POSTED reconciliation");
        if(!BalanceSignal.preview("amount",false,b).equals("Debit · 329.96 RSD"))throw new AssertionError("amount");
        if(!BalanceSignal.preview("kind",false,b).equals("Debit"))throw new AssertionError("kind");
        if(!BalanceSignal.preview("private",false,b).equals(BalanceSignal.preview("unexpected",false,null)))throw new AssertionError("privacy");
        if(BalanceSignal.preview("amount",true,null).contains("RSD"))throw new AssertionError("unknown");
        for(String paid:new String[]{"1.500","1.500,00","1500,00","1500.00","1\u00a0500"}){
            BalanceSignal local=BalanceSignal.parse(posted.replace("329.96",paid).replace("12,345.67","48.838"));
            if(local==null||local.amount!=150000||local.bank!=4883800)throw new AssertionError("Domestic POSTED grouping");
        }
        if(BalanceSignal.parse(posted.replace("MAXI","BANKOMAT"))!=null)throw new AssertionError("POSTED ATM");
        BalanceSignal debitExample=BalanceSignal.parse("Evidentiran je odliv sa racuna\n[redacted] u iznosu od 123.456,00 RSD.\nRaspolozivo stanje:\n345.678,90 RSD.");
        if(debitExample==null||debitExample.bank!=34567890L||debitExample.amount!=12345600L||!debitExample.last.isEmpty())throw new AssertionError("Account debit with grouped amount");
        String date=java.time.LocalDate.now().format(java.time.format.DateTimeFormatter.ofPattern("dd.MM.uuuu"));
        String yettel="Karticom ****9876, iznos: 1,234.56 RSD, "+date+", 214 - TEMPO 001 BEOGRAD . Trenutno raspolozivo: 8.765,44 RSD 0,00 EUR .";
        BalanceSignal y=BalanceSignal.parse(yettel);
        if(y==null||y.amount!=123456||y.bank!=876544||!y.last.equals("9876")||y.mismatch(1000000,0)||!y.mismatch(990000,0))throw new AssertionError("Yettel mixed locale and dual currency");
        if(BalanceSignal.parse(yettel.replace("0,00 EUR","5,0,0 EUR"))!=null)throw new AssertionError("Malformed second currency");
        BalanceSignal incoming=BalanceSignal.parse("Na tvoj tekuci racun je uplaceno 2,000.00 RSD. Trenutno raspolozivo stanje je: 11,800.00 RSD.");
        if(incoming==null||!incoming.last.isEmpty()||incoming.amount!=-200000||incoming.bank!=1180000||!incoming.mismatch(1000000,0)||incoming.mismatch(980000,0))throw new AssertionError("Incoming without card");
        BalanceSignal debit=BalanceSignal.parse("Evidentiran je odliv sa racuna ............ u iznosu od 1500 dinara. Raspolozivo stanje 8.200,00 RSD");
        if(debit==null||!debit.last.isEmpty()||debit.amount!=150000||debit.bank!=820000||!debit.mismatch(1000000,0))throw new AssertionError("Outgoing without card");
        BalanceSignal postedCredit=BalanceSignal.parse("Evidentiran je priliv na racun [redacted] u iznosu od 1.500 RSD. Raspolozivo stanje: 3.500 RSD.");
        if(postedCredit==null||postedCredit.amount!=-150000||postedCredit.bank!=350000||postedCredit.mismatch(200000,0))throw new AssertionError("BP credit");
        BalanceSignal only=BalanceSignal.parse("Trenutno raspolozivo stanje je: 8.200,00 RSD");
        if(only==null||only.amount!=0||only.bank!=820000||!only.mismatch(1000000,0))throw new AssertionError("Balance-only");
        for(String t:new String[]{"OTP "+p,"Odbijeno "+p,"Rezervisano "+p,p.replace("RSD","EUR"),p+p})
            if(BalanceSignal.parse(t)!=null)throw new AssertionError();
    }
}
