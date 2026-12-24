package rs.monetra.personal;

import android.app.Activity;
import android.webkit.WebView;

/** Direct APK edition only. The Play bundle compiles a different class. */
final class Distribution {
    static boolean isPlay(){return false;}
    static void attach(Activity activity, WebView web){
        web.addJavascriptInterface(new Updates.Menu(activity),"MonetraUpdates");
    }
    static void resume(Activity activity){Updates.resume(activity);}
}
