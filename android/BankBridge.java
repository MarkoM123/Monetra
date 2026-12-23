package rs.monetra.personal;
import android.app.*;
import android.content.*;
import android.content.pm.ResolveInfo;
import android.webkit.JavascriptInterface;
import java.util.*;
import org.json.*;

public final class BankBridge {
    private final Activity a;
    BankBridge(Activity activity){a=activity;}
    @JavascriptInterface public void settings(){
        a.runOnUiThread(()->a.startActivity(new Intent(android.provider.Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS)));
    }
    @JavascriptInterface public String status() throws JSONException{
        SharedPreferences p=BankListener.prefs(a);
        return new JSONObject().put("sms",android.provider.Telephony.Sms.getDefaultSmsPackage(a)).put("on",p.getBoolean("on",false)).put("apps",new JSONArray(p.getStringSet("apps",Collections.emptySet())))
            .put("days",p.getInt("days",7)).put("connected",BankListener.connected)
            .put("granted",android.os.Build.VERSION.SDK_INT<27?BankListener.connected:a.getSystemService(NotificationManager.class).isNotificationListenerAccessGranted(new ComponentName(a,BankListener.class)))
            .put("error",p.getBoolean("error",false)).put("expired",p.getBoolean("expired",false)).toString();
    }
    @JavascriptInterface public String apps() throws JSONException{
        JSONObject apps=new JSONObject();
        for(ResolveInfo r:a.getPackageManager().queryIntentActivities(new Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER),0)){
            String name=r.activityInfo.packageName;
            if(!name.equals(a.getPackageName()))apps.put(name,r.loadLabel(a.getPackageManager()).toString());
        }
        return apps.toString();
    }
    @JavascriptInterface public boolean configure(boolean on,String names,int days)throws JSONException{
        if(names==null||names.length()>8192||days<1||days>30)return false;
        JSONArray list=new JSONArray(names);
        if(list.length()>32)return false;
        JSONObject installed=new JSONObject(apps());
        Set<String> set=new HashSet<>();
        for(int i=0;i<list.length();i++){
            String pkg=list.getString(i);
            if(pkg.startsWith("sms:")){
                String[] fields=pkg.split(":",3);
                if(fields.length!=3 || fields[2].trim().isEmpty() || fields[2].length()>80 ||
                   on&&!fields[1].equals(android.provider.Telephony.Sms.getDefaultSmsPackage(a)))return false;
            }else if(on&&(!installed.has(pkg)||pkg.equals(android.provider.Telephony.Sms.getDefaultSmsPackage(a))))return false;
            set.add(pkg);
        }
        synchronized(BankListener.class){
            return BankListener.prefs(a).edit().putBoolean("on",on&&!set.isEmpty()).putStringSet("apps",set)
                .putInt("days",Math.max(1,Math.min(30,days))).commit();
        }
    }
    @JavascriptInterface public String batch() throws Exception{if(!BankListener.prefs(a).getBoolean("on",false))return "[]";return BankListener.read(a,null);}
    @JavascriptInterface public void ack(String id)throws Exception{if(id!=null&&("*".equals(id)||id.matches("[a-zA-Z0-9+/]{43}=")))BankListener.read(a,id);}
}
