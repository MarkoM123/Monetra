package rs.monetra.personal;

public final class NotificationConsentTest {
    public static void main(String[] args){
        int combinations = 0;
        for (int version : new int[]{0, NotificationConsent.VERSION, NotificationConsent.VERSION+1})
            for (boolean grant : new boolean[]{false,true})
                for (boolean enabled : new boolean[]{false,true})
                    for (boolean sources : new boolean[]{false,true}){
                        boolean expected = version==NotificationConsent.VERSION && grant && enabled && sources;
                        if (NotificationConsent.canMonitor(version,grant,enabled,sources)!=expected)
                            throw new AssertionError("Unexpected consent policy result");
                        combinations++;
                    }
        System.out.println("Notification consent policy: "+combinations+" combinations passed");
    }
}
