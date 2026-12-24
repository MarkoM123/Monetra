package rs.monetra.personal;

/** Current disclosure revision. Prior grants alone do not authorize capture. */
final class NotificationConsent {
    static final int VERSION = 1;
    static boolean canMonitor(int consent, boolean grant, boolean enabled, boolean sources){
        return consent == VERSION && grant && enabled && sources;
    }
}
