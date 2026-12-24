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
    @JavascriptInterface public void settings(String lang){
        a.runOnUiThread(()->{
            final boolean sr = "sr".equals(lang);
            final String title = sr ? "Uključiti praćenje bankarskih obaveštenja?" : "Enable bank notification tracking?";
            final String body = sr
                ? "Android može omogućiti Monetri pristup svim obaveštenjima, uključujući vidljive SMS notifikacije, čak i kada aplikacija nije otvorena. Monetra obrađuje samo izabrane bankarske aplikacije i SMS pošiljaoce radi prepoznavanja iznosa, valuta, trgovaca, završnih cifara kartice, tipa transakcije i raspoloživog stanja.\n\nPrihvaćena obaveštenja privremeno se čuvaju šifrovano na uređaju. Izdvojeni podaci ostaju lokalno radi pregleda ili opcionog automatskog knjiženja. Monetra ne šalje sadržaj obaveštenja ili evidenciju na svoj server. Filteri nisu nepogrešivi.\n\nPraćenje je opciono. Zaustavi ga u Automatika i izvodi, opozovi Android pristup ili obriši događaje. Ručni unos radi bez dozvole."
                : "Android may give Monetra access to all notifications, including visible SMS notifications, even when Monetra is closed. Monetra processes only selected bank apps and SMS sender labels to identify amounts, currencies, merchants, card endings, transaction types and available balances.\n\nAccepted alerts are temporarily encrypted on your device. Extracted data stays local for review or optional automatic posting. Monetra does not send notification contents or your ledger to its server. Filters are not perfect.\n\nTracking is optional. Stop it in Automation & statements, revoke Android access or clear events. Manual entry works without access.";
            AlertDialog.Builder consent = new AlertDialog.Builder(a).setTitle(title).setMessage(body);
            if (Distribution.isPlay() && a instanceof MainActivity)
                consent.setNeutralButton(sr ? "Privatnost" : "Privacy policy",(dialog,which)->((MainActivity)a).showPrivacy(lang));
            consent.setNegativeButton(sr ? "Ne sada" : "Not now", null)
                .setPositiveButton(sr ? "Slažem se – nastavi" : "I agree – continue",(dialog,which)->{
                    synchronized(BankListener.class){
                        SharedPreferences p=BankListener.prefs(a);
                        BankListener.permitted(a,p);
                        if (!p.edit().putInt("consent",NotificationConsent.VERSION)
                            .putBoolean("hadGrant",BankListener.granted(a)).commit()) return;
                    }
                    a.startActivity(new Intent(android.provider.Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS));
                }).show();
        });
    }
    @JavascriptInterface public void withdraw(){
        synchronized(BankListener.class){
            BankListener.prefs(a).edit().putBoolean("on",false).putInt("consent",0)
                .putBoolean("hadGrant",false).commit();
        }
    }
    @JavascriptInterface public String status() throws JSONException{
        synchronized(BankListener.class){
            SharedPreferences p=BankListener.prefs(a);
            boolean active=BankListener.permitted(a,p);
            return new JSONObject().put("sms",android.provider.Telephony.Sms.getDefaultSmsPackage(a)).put("on",active)
                .put("consented",p.getInt("consent",0)==NotificationConsent.VERSION)
                .put("apps",new JSONArray(p.getStringSet("apps",Collections.emptySet())))
                .put("days",p.getInt("days",7)).put("connected",BankListener.connected)
                .put("granted",BankListener.granted(a))
                .put("error",p.getBoolean("error",false)).put("expired",p.getBoolean("expired",false)).toString();
        }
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
            SharedPreferences p=BankListener.prefs(a);
            BankListener.permitted(a,p);
            if (on && !set.isEmpty() && !NotificationConsent.canMonitor(p.getInt("consent",0),BankListener.granted(a),true,!set.isEmpty())) return false;
            return p.edit().putBoolean("on",on&&!set.isEmpty()).putStringSet("apps",set)
                .putInt("days",Math.max(1,Math.min(30,days))).commit();
        }
    }
    @JavascriptInterface public String batch() throws Exception{
        synchronized(BankListener.class){
            if(!BankListener.permitted(a,BankListener.prefs(a)))return "[]";
            return BankListener.read(a,null);
        }
    }
    @JavascriptInterface public void ack(String id)throws Exception{if(id!=null&&("*".equals(id)||id.matches("[a-zA-Z0-9+/]{43}=")))BankListener.read(a,id);}
}
