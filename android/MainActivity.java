package rs.monetra.personal;

import android.app.Activity;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.print.PrintManager;
import android.view.WindowInsets;
import android.webkit.*;
import android.widget.Toast;
import java.io.*;
import java.nio.charset.StandardCharsets;
import java.util.Collections;

/** Serves only the bundled web app. No remote WebView access. */
public final class MainActivity extends Activity {
    private static final String HOME = "https://appassets.androidplatform.net/index.html";
    private WebView web;
    private ValueCallback<Uri[]> upload;
    private String pending;

    private static WebResourceResponse assetError() {
        return new WebResourceResponse("text/plain", "utf-8", 404, "Not Found",
                Collections.emptyMap(), new ByteArrayInputStream(new byte[0]));
    }

    private class LocalAssets extends WebViewClient {
        @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest req) {
            return !req.isForMainFrame() || !HOME.equals(req.getUrl().buildUpon().fragment(null).build().toString());
        }

        @Override public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest req) {
            Uri url = req.getUrl();
            String path = url.getPath();
            if (!"https".equals(url.getScheme()) || !"appassets.androidplatform.net".equals(url.getAuthority())
                    || url.getQuery()!=null || (req.isForMainFrame()&&!"/index.html".equals(path)) || (!req.isForMainFrame()&&"/index.html".equals(path)) || path == null || !path.matches("/(assets/)?[A-Za-z0-9_-]+[.](js|css|png|webmanifest|html)"))
                return assetError();
            String type = path.endsWith(".js") ? "application/javascript" :
                    path.endsWith(".css") ? "text/css" : path.endsWith(".png") ? "image/png" :
                    path.endsWith(".html") ? "text/html" : "application/manifest+json";
            try {
                return new WebResourceResponse(type, type.equals("image/png") ? null : "UTF-8",
                        getAssets().open(path.substring(1)));
            } catch (IOException e) { return assetError(); }
        }
    }

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        getWindow().addFlags(android.view.WindowManager.LayoutParams.FLAG_SECURE);
        WebView.setWebContentsDebuggingEnabled(false);
        web = new WebView(this);
        android.webkit.CookieManager.getInstance().setAcceptCookie(false);
        web.setBackgroundColor(0xff101516);
        android.widget.FrameLayout container = new android.widget.FrameLayout(this);
        container.addView(web);
        if (Build.VERSION.SDK_INT >= 30) {
            getWindow().setDecorFitsSystemWindows(false);
            container.setOnApplyWindowInsetsListener((v, insets) -> {
                android.graphics.Insets pad = insets.getInsets(WindowInsets.Type.systemBars()
                        | WindowInsets.Type.displayCutout() | WindowInsets.Type.ime());
                v.setPadding(pad.left, pad.top, pad.right, pad.bottom);
                return WindowInsets.CONSUMED;
            });
        }
        setContentView(container);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setAllowFileAccessFromFileURLs(false);
        s.setAllowUniversalAccessFromFileURLs(false);
        s.setJavaScriptCanOpenWindowsAutomatically(false);
        s.setSupportMultipleWindows(false);
        s.setSafeBrowsingEnabled(true);
        s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        s.setBlockNetworkLoads(true);
        s.setDomStorageEnabled(true);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        web.setWebViewClient(new LocalAssets());
        web.setWebChromeClient(new WebChromeClient() {
            @Override public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback,
                                                       FileChooserParams params) {
                if (upload != null) upload.onReceiveValue(null);
                upload = callback;
                Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE)
                        .setType("*/*").putExtra(Intent.EXTRA_MIME_TYPES,
                            new String[]{"application/json","text/csv","application/vnd.openxmlformats-officedocument.spreadsheetml.sheet","text/plain","application/octet-stream"});
                try { startActivityForResult(intent, 1); }
                catch (android.content.ActivityNotFoundException e) { upload = null; callback.onReceiveValue(null); }
                return true;
            }
        });
        Distribution.attach(this, web);
        web.addJavascriptInterface(new Vault(), "LedgerVault");
        web.addJavascriptInterface(new BankBridge(this), "BankInbox");
        registerReceiver(screenOff,new android.content.IntentFilter(Intent.ACTION_SCREEN_OFF));
        web.addJavascriptInterface(new Documents(), "MonetraNative");
        web.loadUrl(HOME);
    }

    void showPrivacy(String language) {
        if (!Distribution.isPlay()) return;
        final boolean sr = "sr".equals(language);
        runOnUiThread(() -> {
                try (InputStream in = getAssets().open(sr ? "policy-sr.txt" : "policy-en.txt");
                     ByteArrayOutputStream bytes = new ByteArrayOutputStream()) {
                    byte[] buffer = new byte[4096];
                    for (int n; (n = in.read(buffer)) != -1;) {
                        if (bytes.size() + n > 100000) throw new IOException("Policy too large");
                        bytes.write(buffer, 0, n);
                    }
                    new android.app.AlertDialog.Builder(MainActivity.this)
                        .setTitle(sr ? "Politika privatnosti" : "Privacy policy")
                        .setMessage(new String(bytes.toByteArray(), StandardCharsets.UTF_8))
                        .setPositiveButton(android.R.string.ok, null).show();
                } catch (IOException error) {
                    Toast.makeText(MainActivity.this, sr ? "Politika nije dostupna" : "Policy unavailable", Toast.LENGTH_LONG).show();
                }
            });
        }
    @Override protected void onNewIntent(Intent i){super.onNewIntent(i);setIntent(i);}
    private final android.os.Handler captureTimer=new android.os.Handler(android.os.Looper.getMainLooper());
    private boolean resumed;
    private final Runnable protectScreen=()->getWindow().addFlags(android.view.WindowManager.LayoutParams.FLAG_SECURE);
    private android.os.CancellationSignal auth;
    private final android.content.BroadcastReceiver screenOff=new android.content.BroadcastReceiver(){
        @Override public void onReceive(android.content.Context c,Intent i){
            if(auth!=null)auth.cancel();
            protectScreen.run();
            web.evaluateJavascript("window.dispatchEvent(new Event('monetra-lock'))",null);
        }
    };
    private void result(String nonce,boolean ok){
        if(!isDestroyed())web.evaluateJavascript("window.monetraAuth?.('"+nonce+"',"+(ok&&resumed)+")",null);
    }
    public final class Documents {
        @JavascriptInterface public void protect(){runOnUiThread(protectScreen);}
        @JavascriptInterface public boolean available(){
            if(!"rs.monetra.personal".equals(getPackageName())||!Distribution.isPlay()||Build.VERSION.SDK_INT<30)return false;
            try{return getSystemService(android.hardware.biometrics.BiometricManager.class).canAuthenticate(15)==0;}
            catch(Exception ignored){return false;}
        }
        @JavascriptInterface public void authenticate(String nonce,boolean enroll,boolean credential,String lang){
            if(nonce==null||!nonce.matches("[a-f0-9]{32}"))return;
            runOnUiThread(()->{
                if(!"rs.monetra.personal".equals(getPackageName())||!Distribution.isPlay()||Build.VERSION.SDK_INT<30||!resumed||auth!=null){result(nonce,false);return;}
                try{
                    boolean sr="sr".equals(lang);
                    android.hardware.biometrics.BiometricPrompt.Builder builder=new android.hardware.biometrics.BiometricPrompt.Builder(MainActivity.this)
                        .setTitle("Monetra").setAllowedAuthenticators(credential?android.hardware.biometrics.BiometricManager.Authenticators.DEVICE_CREDENTIAL:android.hardware.biometrics.BiometricManager.Authenticators.BIOMETRIC_STRONG);
                    if(!credential)builder.setNegativeButton(sr?"Otkaži":"Cancel",getMainExecutor(),(d,i)->{auth=null;result(nonce,false);});
                    android.hardware.biometrics.BiometricPrompt prompt=builder.build();
                    android.hardware.biometrics.BiometricPrompt.AuthenticationCallback cb=new android.hardware.biometrics.BiometricPrompt.AuthenticationCallback(){
                        @Override public void onAuthenticationError(int code,CharSequence msg){auth=null;result(nonce,false);}
                        @Override public void onAuthenticationSucceeded(android.hardware.biometrics.BiometricPrompt.AuthenticationResult r){
                            auth=null;
                            try{
                                if(!credential)r.getCryptoObject().getCipher().doFinal(nonce.getBytes(StandardCharsets.UTF_8));
                                result(nonce,true);
                            }catch(Exception ignored){result(nonce,false);}
                        }
                    };
                    auth=new android.os.CancellationSignal();
                    if(credential){prompt.authenticate(auth,getMainExecutor(),cb);return;}
                    String alias="monetra-screen-v1";
                    java.security.KeyStore store=java.security.KeyStore.getInstance("AndroidKeyStore");
                    store.load(null);
                    if(enroll){
                        javax.crypto.KeyGenerator gen=javax.crypto.KeyGenerator.getInstance("AES","AndroidKeyStore");
                        gen.init(new android.security.keystore.KeyGenParameterSpec.Builder(alias,android.security.keystore.KeyProperties.PURPOSE_ENCRYPT)
                            .setBlockModes("GCM").setEncryptionPaddings("NoPadding").setUserAuthenticationRequired(true)
                            .setUserAuthenticationParameters(0,android.security.keystore.KeyProperties.AUTH_BIOMETRIC_STRONG)
                            .setInvalidatedByBiometricEnrollment(true).build());
                        gen.generateKey();
                    }
                    javax.crypto.Cipher cipher=javax.crypto.Cipher.getInstance("AES/GCM/NoPadding");
                    cipher.init(javax.crypto.Cipher.ENCRYPT_MODE,store.getKey(alias,null));
                    prompt.authenticate(new android.hardware.biometrics.BiometricPrompt.CryptoObject(cipher),auth,getMainExecutor(),cb);
                }catch(Exception ignored){auth=null;result(nonce,false);}
            });
        }

        @JavascriptInterface public void screenshotMode(String lang){
            runOnUiThread(()->{
                if(!resumed || isFinishing() || isDestroyed())return;
                boolean sr="sr".equals(lang);
                boolean secure=(getWindow().getAttributes().flags & android.view.WindowManager.LayoutParams.FLAG_SECURE)!=0;
                if(!secure){
                    captureTimer.removeCallbacks(protectScreen);protectScreen.run();
                    Toast.makeText(MainActivity.this,sr?"Zaštita uključena":"Screen protected",Toast.LENGTH_SHORT).show();return;
                }
                new android.app.AlertDialog.Builder(MainActivity.this)
                    .setTitle(sr?"Dozvoli snimke na 5 minuta?":"Allow screenshots for 5 minutes?")
                    .setMessage(sr?"Snimci i deljenje ekrana mogu otkriti finansijske podatke. Zaštita se vraća kada napustiš aplikaciju ili posle 5 minuta. Ponovi ovu radnju da je odmah vratiš.":"Screenshots and sharing may expose financial data. Protection returns on leaving the app or after 5 minutes. Tap again to restore it immediately.")
                    .setNegativeButton(android.R.string.cancel,null)
                    .setPositiveButton(sr?"Dozvoli":"Allow",(dialog,which)->{
                        if(!resumed || isFinishing() || isDestroyed())return;
                        captureTimer.removeCallbacks(protectScreen);
                        getWindow().clearFlags(android.view.WindowManager.LayoutParams.FLAG_SECURE);
                        captureTimer.postDelayed(protectScreen,300000L);
                        Toast.makeText(MainActivity.this,sr?"Snimci su omogućeni":"Screenshots enabled",Toast.LENGTH_SHORT).show();
                    }).show();
            });
        }
        @JavascriptInterface public String buildInfo(){
            try(BufferedReader br=new BufferedReader(new InputStreamReader(getAssets().open("build.txt")))){
                android.content.pm.PackageInfo info=getPackageManager().getPackageInfo(getPackageName(),0);
                return info.versionName+" ("+info.versionCode+") "+br.readLine();
            }catch(Exception ignored){return "Monetra · Android";}
        }
        @JavascriptInterface public boolean isPlay(){ return Distribution.isPlay(); }

        @JavascriptInterface public void privacy(String language){showPrivacy(language);}

        @JavascriptInterface public void print() {
            runOnUiThread(() -> {
                PrintManager manager = getSystemService(PrintManager.class);
                if (manager != null) manager.print("Monetra", web.createPrintDocumentAdapter("Monetra"), null);
            });
        }
        @JavascriptInterface public void save(String body, String ext) {
            if (body == null || body.length()>70000000 || !("json".equals(ext) || "csv".equals(ext))) return;
            runOnUiThread(() -> {
                if (pending != null) return;
                pending = body;
                Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE)
                        .setType("json".equals(ext) ? "application/json" : "text/csv")
                        .putExtra(Intent.EXTRA_TITLE, "Monetra-" + java.time.LocalDate.now() + "." + ext);
                try { startActivityForResult(intent, 2); }
                catch (android.content.ActivityNotFoundException e) { pending = null; notifySave(false); }
            });
        }
    }

    private void notifySave(boolean ok) {
        runOnUiThread(() -> Toast.makeText(this, ok ? "Sačuvano" : "Čuvanje nije uspelo", Toast.LENGTH_LONG).show());
    }

    @Override protected void onActivityResult(int request, int result, Intent intent) {
        super.onActivityResult(request, result, intent);
        Uri uri = result == RESULT_OK && intent != null ? intent.getData() : null;
        if (uri != null && !"content".equals(uri.getScheme())) uri = null;
        if (request == 1 && upload != null) {
            upload.onReceiveValue(uri == null ? null : new Uri[]{uri});
            upload = null;
        } else if (request == 2) {
            String data = pending;
            pending = null;
            if (uri == null) return;
            if (data == null) { notifySave(false); return; }
            final Uri target = uri;
            new Thread(() -> {
                try (OutputStream out = getContentResolver().openOutputStream(target, "wt")) {
                    if (out == null) throw new IOException();
                    out.write(data.getBytes(StandardCharsets.UTF_8));
                } catch (IOException | RuntimeException e) { notifySave(false); return; }
                notifySave(true);
            }).start();
        }
    }

    @Override protected void onResume(){super.onResume(); resumed=true; if(web!=null)web.evaluateJavascript("window.dispatchEvent(new Event('monetra-resume'))",null); Distribution.resume(this);}
    @Override protected void onPause() {
        resumed=false; captureTimer.removeCallbacks(protectScreen); protectScreen.run();
        if (web != null) web.evaluateJavascript("window.dispatchEvent(new Event('monetra-background'))", null);
        super.onPause();
    }

    @Override public void onBackPressed() {
        web.evaluateJavascript("!!document.querySelector('dialog[open]')", result -> {
            if ("true".equals(result)) web.evaluateJavascript("document.querySelector('dialog[open]')?.dispatchEvent(new Event('cancel'))", null);
            else if (web.canGoBack()) web.goBack();
            else finish();
        });
    }
    @Override protected void onDestroy() {
        try{unregisterReceiver(screenOff);}catch(IllegalArgumentException ignored){}
        if(auth!=null)auth.cancel();
        web.destroy();
        super.onDestroy();
    }
}
