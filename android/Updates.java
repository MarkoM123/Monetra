package rs.monetra.personal;
import android.app.*;
import android.content.*;
import android.content.pm.*;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import android.webkit.JavascriptInterface;
import android.widget.Toast;
import java.io.*;
import java.net.*;
import java.security.MessageDigest;
import java.util.concurrent.atomic.AtomicBoolean;
import javax.net.ssl.HttpsURLConnection;

public final class Updates extends BroadcastReceiver {
    private static final AtomicBoolean busy=new AtomicBoolean();
    private static SharedPreferences prefs(Context a){return a.getSharedPreferences("updates",0);}
    private static void record(Context c,String event){
        prefs(c).edit().putString("event",event).putLong("time",System.currentTimeMillis()).apply();
    }
    private static void say(Activity a,String s){
        a.runOnUiThread(()->{if(!a.isDestroyed())Toast.makeText(a,s,Toast.LENGTH_LONG).show();});
    }
    private static long code(PackageInfo p){return Build.VERSION.SDK_INT>=28?p.getLongVersionCode():p.versionCode;}
    private static int flags(){return Build.VERSION.SDK_INT>=28?PackageManager.GET_SIGNING_CERTIFICATES:PackageManager.GET_SIGNATURES;}
    private static String signer(PackageInfo p)throws Exception{
        android.content.pm.Signature[] signers=Build.VERSION.SDK_INT>=28?p.signingInfo.getApkContentsSigners():p.signatures;
        Release.require(signers!=null&&signers.length==1);
        return Release.hex(MessageDigest.getInstance("SHA-256").digest(signers[0].toByteArray()));
    }
    private static PackageInfo current(Context c)throws Exception{
        return c.getPackageManager().getPackageInfo(Release.ID,flags());
    }
    private static byte[] limited(InputStream in,int max)throws Exception{
        ByteArrayOutputStream b=new ByteArrayOutputStream();
        byte[] buf=new byte[1024];int n;
        while((n=in.read(buf))!=-1){Release.require(n+b.size()<=max);b.write(buf,0,n);}
        return b.toByteArray();
    }
    private static HttpsURLConnection connect(String url)throws Exception{
        for(int i=0;i<2;i++){
            HttpsURLConnection c=(HttpsURLConnection)new URL(url).openConnection();
            c.setConnectTimeout(12000);c.setReadTimeout(20000);c.setUseCaches(false);
            c.setInstanceFollowRedirects(false);c.setRequestProperty("Accept-Encoding","identity");
            int status=c.getResponseCode();
            if(status==200)return c;
            String next=c.getHeaderField("Location");c.disconnect();
            Release.require(status==302||status==307);
            Release.redirect(new URI(next));url=next;
        }
        throw new SecurityException();
    }
    static void resume(Activity a){
        try{
            SharedPreferences p=prefs(a);
            int target=p.getInt("target",0);
            PackageInfo info=current(a);
            if(target>0&&code(info)>=target){
                boolean ok=target==code(info)&&info.versionName.equals(p.getString("label",""))&&Release.CERT.equals(signer(info));
                record(a,ok?"installed":"identity-mismatch");
                if(ok)p.edit().remove("target").apply();
            }
            if(System.currentTimeMillis()-p.getLong("last",0)>86400000L)check(a,false);
        }catch(Exception e){record(a,"package-error");}
    }
    public static final class Menu {
        private final Activity a;
        Menu(Activity activity){a=activity;}
        @JavascriptInterface public void check(){a.runOnUiThread(()->Updates.check(a,true));}
        @JavascriptInterface public String report(){
            try{return current(a).versionName+" / "+prefs(a).getString("event","none")+" / "+prefs(a).getLong("time",0);}
            catch(Exception e){return "package-error";}
        }
    }
    static void check(Activity a,boolean manual){
        if(!busy.compareAndSet(false,true))return;
        new Thread(()->{
            try{
                SharedPreferences p=prefs(a);
                p.edit().putLong("last",System.currentTimeMillis()).apply();
                byte[] pin;
                try(InputStream in=a.getAssets().open("release.der")){pin=limited(in,512);}
                catch(FileNotFoundException e){record(a,"unconfigured");if(manual)say(a,"Kanal ažuriranja nije podešen");return;}
                PackageInfo info=current(a);
                Release.require(Release.CERT.equals(signer(info)));
                byte[] metadata;
                HttpsURLConnection conn=connect(Release.FEED);
                try(InputStream in=conn.getInputStream()){metadata=limited(in,8192);}finally{conn.disconnect();}
                int highest=p.getInt("highest",0);
                Release r=new Release(metadata,pin,0,highest,System.currentTimeMillis()/1000);
                Release.require(r.code>=code(info)&&(r.code!=highest||r.digest.equals(p.getString("digest",""))));
                Release.require(p.edit().putInt("highest",r.code).putString("digest",r.digest).commit());
                if(r.code==code(info)){record(a,"current");if(manual)say(a,"Aktuelna verzija");return;}
                record(a,r.mandatory?"required":"available");
                a.runOnUiThread(()->{
                    if(a.isFinishing()||a.isDestroyed()||!a.hasWindowFocus())return;
                    new AlertDialog.Builder(a).setTitle((r.mandatory?"Obavezno ažuriranje ":"Monetra ")+r.version)
                     .setMessage(r.notes+"\n"+r.size+" B").setNegativeButton("Otkaži",null)
                     .setPositiveButton("Preuzmi i proveri",(dlg,i)->{
                        if(!a.getPackageManager().canRequestPackageInstalls()){
                            try{a.startActivity(new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,Uri.parse("package:"+Release.ID)));}
                            catch(ActivityNotFoundException e){say(a,"Instalacija nije dostupna");}
                            say(a,"Posle dozvole ponovite proveru.");return;
                        }
                        if(busy.compareAndSet(false,true))new Thread(()->install(a,r)).start();
                     }).show();
                });
            }catch(Exception e){record(a,"check-rejected");if(manual)say(a,"Provera ažuriranja nije uspela");}
            finally{busy.set(false);}
        }).start();
    }
    private static void install(Activity a,Release r){
        File f=new File(a.getCacheDir(),"monetra-stage.apk");
        PackageInstaller installer=a.getPackageManager().getPackageInstaller();
        int id=-1;
        try{
            HttpsURLConnection c=connect(r.url);
            try(InputStream in=c.getInputStream();FileOutputStream out=new FileOutputStream(f)){
                r.transfer(in,out,f.getParentFile().getUsableSpace());
            }finally{c.disconnect();}
            PackageInfo p=a.getPackageManager().getPackageArchiveInfo(f.getPath(),flags());
            Release.require(p!=null);r.identity(p.packageName,code(p),p.versionName,signer(p));
            Release.require(r.code>code(current(a))&&r.code==prefs(a).getInt("highest",0)&&System.currentTimeMillis()/1000<r.expires);
            PackageInstaller.SessionParams params=new PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL);
            params.setAppPackageName(Release.ID);params.setSize(r.size);
            if(Build.VERSION.SDK_INT>=31)params.setRequireUserAction(PackageInstaller.SessionParams.USER_ACTION_REQUIRED);
            id=installer.createSession(params);
            try(PackageInstaller.Session session=installer.openSession(id)){
                try(InputStream in=new FileInputStream(f);OutputStream out=session.openWrite("base.apk",0,r.size)){
                    r.transfer(in,out,Long.MAX_VALUE);session.fsync(out);
                }
                // PackageInstaller fills in status extras, requiring a mutable, explicit callback.
                PendingIntent result=PendingIntent.getBroadcast(a,id,new Intent(a,Updates.class).setAction(Release.ID+".RESULT"),
                    PendingIntent.FLAG_CANCEL_CURRENT|(Build.VERSION.SDK_INT>=31?PendingIntent.FLAG_MUTABLE:0));
                Release.require(prefs(a).edit().putInt("session",id).putInt("target",r.code).putString("label",r.version).commit());
                session.commit(result.getIntentSender());
            }
        }catch(Exception e){
            if(id>=0)try{installer.abandonSession(id);}catch(Exception ignored){}
            record(a,"install-rejected");say(a,"Ažuriranje prekinuto. Proverite mrežu i slobodan prostor.");
        }finally{f.delete();busy.set(false);}
    }
    @Override public void onReceive(Context c,Intent i){
        if(!(Release.ID+".RESULT").equals(i.getAction())||i.getIntExtra(PackageInstaller.EXTRA_SESSION_ID,-1)!=prefs(c).getInt("session",-2))return;
        int status=i.getIntExtra(PackageInstaller.EXTRA_STATUS,PackageInstaller.STATUS_FAILURE);
        if(status==PackageInstaller.STATUS_PENDING_USER_ACTION){
            Intent confirm=i.getParcelableExtra(Intent.EXTRA_INTENT);
            try{c.startActivity(confirm.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));}catch(RuntimeException e){record(c,"confirmation-failed");}
        }else{
            record(c,status==0?"pending-verification":"installer-"+status);
            SharedPreferences.Editor edit=prefs(c).edit().remove("session");
            if(status!=0)edit.remove("target");edit.apply();
        }
    }
}
