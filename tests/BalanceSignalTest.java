package rs.monetra.personal;
public class BalanceSignalTest {
    public static void main(String[] args){
        String p="Karticom ****1234 iznos 3500 RSD Maxi trenutno raspolozivo 174000 RSD";
        BalanceSignal s=BalanceSignal.parse(p);
        if(s==null||!s.mismatch(18000000,0)||s.mismatch(18000000,250000)||s.mismatch(17750000,0))throw new AssertionError();
        String posted="Placeno kart.br. ****0000 / 213 - MAXI 641 / NOVI BEOGRAD RS / RSD 329.96 / Raspolozivo: RSD 12,345.67";
        BalanceSignal b=BalanceSignal.parse(posted);
        if(b==null||b.amount!=32996||b.bank!=1234567||!b.last.equals("0000")||!b.mismatch(1300000,0)||b.mismatch(1267563,0))throw new AssertionError("POSTED reconciliation");
        if(BalanceSignal.parse(posted.replace("MAXI","BANKOMAT"))!=null)throw new AssertionError("POSTED ATM");
        for(String t:new String[]{"OTP "+p,"Odbijeno "+p,"Rezervisano "+p,p.replace("RSD","EUR"),p+p})
            if(BalanceSignal.parse(t)!=null)throw new AssertionError();
    }
}
