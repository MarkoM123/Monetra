package rs.monetra.personal;
public class BalanceSignalTest {
    public static void main(String[] args){
        String p="Karticom ****1234 iznos 3500 RSD Maxi trenutno raspolozivo 174000 RSD";
        BalanceSignal s=BalanceSignal.parse(p);
        if(s==null||!s.mismatch(18000000,0)||s.mismatch(18000000,250000)||s.mismatch(17750000,0))throw new AssertionError();
        for(String t:new String[]{"OTP "+p,"Odbijeno "+p,"Rezervisano "+p,p.replace("RSD","EUR"),p+p})
            if(BalanceSignal.parse(t)!=null)throw new AssertionError();
    }
}
