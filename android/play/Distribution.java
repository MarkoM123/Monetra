package rs.monetra.personal;

import android.app.Activity;
import android.webkit.WebView;

/** Google Play is the only update mechanism in this edition. */
final class Distribution {
    static boolean isPlay(){return true;}
    static void attach(Activity activity, WebView web){
        web.addJavascriptInterface(new RateBridge(web), "RateBridge");
        web.addJavascriptInterface(new HouseholdBridge(activity), "HouseholdBridge");
    }
    static void resume(Activity activity){}
}
