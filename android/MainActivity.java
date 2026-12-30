package rs.monetra.personal;

import android.app.Activity;
import android.content.Intent;
import android.net.Uri;
import android.provider.DocumentsContract;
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
    // The user grants access to a dedicated directory. Never edit or delete existing documents.
    private final java.util.concurrent.ExecutorService familyWorker=java.util.concurrent.Executors.newSingleThreadExecutor();
    private android.content.SharedPreferences folderPrefs(){return getSharedPreferences("household_folder",0);}
    private String folder(){return folderPrefs().getString("tree","");}
    private void disconnectFolder(){
        String old=folder();
        folderPrefs().edit().clear().apply();
        if(!old.isEmpty())try{getContentResolver().releasePersistableUriPermission(Uri.parse(old),3);}catch(RuntimeException ignored){}
    }
    private void familyReply(String nonce,String value){
        runOnUiThread(()->{if(!isDestroyed()&&!isFinishing())web.evaluateJavascript(
            "window.familyReply?.('"+nonce+"',"+(value==null?"null":org.json.JSONObject.quote(value))+")",null);});
    }
    private String householdIO(String tree,String prefix,String suffix,String body)throws Exception{
        if(!resumed||tree.isEmpty()||!tree.equals(folder())||!prefix.matches("monetra-[a-f0-9]{32}-[0-9]{4}-[0-9]{2}-"))throw new IOException();
        Uri root=Uri.parse(tree);
        String id=DocumentsContract.getTreeDocumentId(root);
        android.content.ContentResolver resolver=getContentResolver();
        if(body!=null){
            if(!suffix.matches("[a-f0-9]{32}-[0-9]{16}")||body.length()>12000||!body.matches("[A-Za-z0-9+/=]+"))throw new IOException();
            if(!resumed||!tree.equals(folder()))throw new IOException();
            Uri file=DocumentsContract.createDocument(resolver,DocumentsContract.buildDocumentUriUsingTree(root,id),"application/octet-stream",prefix+suffix+".mtr");
            if(file==null)throw new IOException();
            try(OutputStream stream=resolver.openOutputStream(file,"w")){
                if(stream==null)throw new IOException();
                stream.write(body.getBytes(StandardCharsets.US_ASCII));
            }
            return "ok";
        }
        java.util.Map<String,String> latest=new java.util.HashMap<>();
        java.util.Map<String,Uri> files=new java.util.HashMap<>();
        try(android.database.Cursor rows=resolver.query(DocumentsContract.buildChildDocumentsUriUsingTree(root,id),
                new String[]{DocumentsContract.Document.COLUMN_DISPLAY_NAME,DocumentsContract.Document.COLUMN_DOCUMENT_ID},null,null,null)){
            if(rows==null||rows.getExtras().getBoolean(DocumentsContract.EXTRA_LOADING))throw new IOException();
            while(rows.moveToNext()){
                String name=rows.getString(0);
                if(name==null||!name.startsWith(prefix)||!name.substring(prefix.length()).matches("[a-f0-9]{32}-[0-9]{16}\\.mtr"))continue;
                String person=name.substring(prefix.length(),prefix.length()+32);
                if(!latest.containsKey(person)||latest.get(person).compareTo(name)<0){
                    latest.put(person,name);
                    files.put(person,DocumentsContract.buildDocumentUriUsingTree(root,rows.getString(1)));
                }
                if(files.size()>40)throw new IOException();
            }
        }
        org.json.JSONArray result=new org.json.JSONArray();
        for(String person:files.keySet()){
            try(InputStream in=resolver.openInputStream(files.get(person));ByteArrayOutputStream bytes=new ByteArrayOutputStream()){
                if(in==null)throw new IOException();
                byte[] buffer=new byte[2048];
                for(int n;(n=in.read(buffer))!=-1;){
                    if(bytes.size()+n>12000)throw new IOException();
                    bytes.write(buffer,0,n);
                }
                String token=bytes.toString("US-ASCII");
                if(!token.matches("[A-Za-z0-9+/=]+"))throw new IOException();
                result.put(new org.json.JSONArray().put(latest.get(person)).put(token));
            }
        }
        return result.toString();
    }
    public final class FamilyFolder {
        @JavascriptInterface public void choose(){
            runOnUiThread(()->{
                try{startActivityForResult(new Intent(Intent.ACTION_OPEN_DOCUMENT_TREE)
                    .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION|Intent.FLAG_GRANT_WRITE_URI_PERMISSION|Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION),3);}
                catch(RuntimeException e){familyReply("choose",null);}
            });
        }
        @JavascriptInterface public void stop(){disconnectFolder();}
        @JavascriptInterface public void exchange(String nonce,String prefix,String suffix,String data){
            if(nonce==null||!nonce.matches("[a-f0-9-]{36}"))return;
            String tree=folder();
            familyWorker.execute(()->{
                try{familyReply(nonce,householdIO(tree,prefix,suffix,data));}
                catch(Exception error){familyReply(nonce,null);}
            });
        }
    }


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
        web.addJavascriptInterface(new FamilyFolder(),"FamilyFolder");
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
    // Installed by the Full notification bridge only. Preserve each tap while
    // authentication is pending without bringing the ledger to the foreground.
    java.util.function.Consumer<Intent> notificationTap;
    @Override protected void onNewIntent(Intent i){
        super.onNewIntent(i);
        setIntent(i);
        if(notificationTap!=null)notificationTap.accept(i);
    }
    private final android.os.Handler captureTimer=new android.os.Handler(android.os.Looper.getMainLooper());
    private volatile boolean resumed, focused;
    private String authNonce;
    private android.app.AlertDialog resetDialog;

    private void cancelReset() {
        if (resetDialog != null) resetDialog.dismiss();
        resetDialog = null;
    }

    // Only the native dialog can perform a reset. The bridge cannot supply
    // the confirmation text or accept on behalf of a person.
    private void askForLocalReset(boolean sr) {
        if (!resumed || !focused || isFinishing() || isDestroyed() || auth != null ||
                resetDialog != null || !Distribution.isPlay() ||
                !"rs.monetra.personal".equals(getPackageName()) ||
                getSystemService(android.app.KeyguardManager.class).isDeviceLocked()) return;
        protectScreen.run();
        final android.widget.EditText word = new android.widget.EditText(this);
        word.setSingleLine(true);
        word.setHint("RESET");
        word.setImportantForAutofill(android.view.View.IMPORTANT_FOR_AUTOFILL_NO_EXCLUDE_DESCENDANTS);
        word.setSaveEnabled(false);
        word.setInputType(android.text.InputType.TYPE_CLASS_TEXT |
                android.text.InputType.TYPE_TEXT_FLAG_NO_SUGGESTIONS);
        final android.app.AlertDialog dialog = new android.app.AlertDialog.Builder(this)
            .setTitle(sr ? "Počni od nule?" : "Start over?")
            .setMessage(sr ?
                "Trajno brišeš sve podatke Monetre na ovom telefonu, uključujući račune, kartice, promet, PIN, podešavanja i lokalne kopije. Spoljni izvozi, deljena fascikla i drugi telefoni ostaju netaknuti. Aplikacija će se zatvoriti. Otvori je ponovo za početno podešavanje. Za brisanje unesi RESET." :
                "Permanently delete all Monetra data on this phone, including accounts, cards, activity, PIN, preferences and local backups. External exports, the shared folder and other phones are unaffected. Reopen Monetra after it closes to start setup. Type RESET to erase.")
            .setView(word)
            .setNegativeButton(sr ? "Otkaži" : "Cancel", null)
            .setPositiveButton(sr ? "Obriši podatke" : "Erase data", null)
            .create();
        dialog.getWindow().addFlags(android.view.WindowManager.LayoutParams.FLAG_SECURE);
        dialog.setOnDismissListener(d -> { if (resetDialog == dialog) resetDialog = null; });
        resetDialog = dialog;
        dialog.show();
        android.widget.Button erase = dialog.getButton(android.content.DialogInterface.BUTTON_POSITIVE);
        erase.setFilterTouchesWhenObscured(true);
        erase.setEnabled(false);
        word.addTextChangedListener(new android.text.TextWatcher() {
            public void beforeTextChanged(CharSequence s, int start, int count, int after) {}
            public void onTextChanged(CharSequence s, int start, int before, int count) {}
            public void afterTextChanged(android.text.Editable s) { erase.setEnabled("RESET".contentEquals(s)); }
        });
        erase.setOnClickListener(v -> {
            if (!resumed || resetDialog != dialog || !dialog.isShowing() || !word.hasWindowFocus() ||
                    !"RESET".contentEquals(word.getText()) || auth != null ||
                    getSystemService(android.app.KeyguardManager.class).isDeviceLocked()) return;
            erase.setEnabled(false);
            try {
                if (getSystemService(android.app.ActivityManager.class).clearApplicationUserData()) return;
            } catch (RuntimeException denied) { /* Leave the existing ledger untouched. */ }
            dialog.dismiss();
            Toast.makeText(this, sr ? "Brisanje nije pokrenuto. Proveri Android podešavanja." :
                "Reset could not start. Check Android settings.", Toast.LENGTH_LONG).show();
        });
    }

    @Override public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        focused=hasFocus;
        if(hasFocus && resumed && web!=null && !isDestroyed())
            web.evaluateJavascript("window.dispatchEvent(new Event('monetra-ready'))",null);
    }
    private boolean captureUntilLock;
    private int captureEpoch;
    private final Runnable protectScreen=()->{
        captureEpoch++;
        captureUntilLock=false;
        getWindow().addFlags(android.view.WindowManager.LayoutParams.FLAG_SECURE);
    };
    private android.os.CancellationSignal auth;
    private final android.content.BroadcastReceiver screenOff=new android.content.BroadcastReceiver(){
        @Override public void onReceive(android.content.Context c,Intent i){
            cancelReset();
            if(auth!=null){
                android.os.CancellationSignal interrupted=auth;
                auth=null; authNonce=null;
                interrupted.cancel();
            }
            protectScreen.run();
            web.evaluateJavascript("window.dispatchEvent(new Event('monetra-lock'))",null);
        }
    };
    private void result(String nonce,boolean ok){
        if(!isDestroyed())web.evaluateJavascript("window.monetraAuth?.('"+nonce+"',"+(ok&&resumed)+")",null);
    }
    public final class Documents {
        @JavascriptInterface public void protect(){runOnUiThread(()->{cancelReset();protectScreen.run();});}
        @JavascriptInterface public void requestLocalReset(String lang) {
            runOnUiThread(() -> {
                if (!resumed || !focused || isDestroyed() || isFinishing()) return;
                web.evaluateJavascript("!!document.querySelector('[data-ledger]:not([inert]):not([hidden]) .profileMenu [data-reset-local]')",
                    allowed -> { if ("true".equals(allowed)) askForLocalReset("sr".equals(lang)); });
            });
        }
        @JavascriptInterface public boolean canPrompt(){
            return resumed && focused && !getSystemService(android.app.KeyguardManager.class).isDeviceLocked();
        }
        @JavascriptInterface public void cancelAuthentication(String nonce){
            runOnUiThread(()->{
                if(auth!=null && authNonce!=null && authNonce.equals(nonce)){
                    android.os.CancellationSignal old=auth;
                    auth=null; authNonce=null;
                    old.cancel();
                }
            });
        }
        @JavascriptInterface public boolean available(){
            if(!"rs.monetra.personal".equals(getPackageName())||!Distribution.isPlay()||Build.VERSION.SDK_INT<30)return false;
            try{
                return getSystemService(android.app.KeyguardManager.class).isDeviceSecure()
                    && getSystemService(android.hardware.biometrics.BiometricManager.class).canAuthenticate(
                        android.hardware.biometrics.BiometricManager.Authenticators.BIOMETRIC_STRONG)
                        ==android.hardware.biometrics.BiometricManager.BIOMETRIC_SUCCESS;
            }
            catch(Exception ignored){return false;}
        }
        @JavascriptInterface public void authenticate(String nonce,boolean enroll,boolean credential,String lang){
            if(nonce==null||!nonce.matches("[a-f0-9]{32}"))return;
            runOnUiThread(()->{
                if(!"rs.monetra.personal".equals(getPackageName())||!Distribution.isPlay()||Build.VERSION.SDK_INT<30||!canPrompt()||auth!=null){result(nonce,false);return;}
                try{
                    if (credential ? enroll || !getSystemService(android.app.KeyguardManager.class).isDeviceSecure() : !available()) {
                        result(nonce,false);
                        return;
                    }
                    boolean sr="sr".equals(lang);
                    authNonce=nonce;
                    android.hardware.biometrics.BiometricPrompt.Builder builder=new android.hardware.biometrics.BiometricPrompt.Builder(MainActivity.this)
                        .setTitle("Monetra")
                        .setSubtitle(enroll?(sr?"Uključi biometriju":"Enable biometrics"):(sr?"Otključaj aplikaciju":"Unlock app"))
                        .setConfirmationRequired(enroll || credential)
                        .setAllowedAuthenticators(credential?android.hardware.biometrics.BiometricManager.Authenticators.DEVICE_CREDENTIAL:android.hardware.biometrics.BiometricManager.Authenticators.BIOMETRIC_STRONG);
                    if(!credential)builder.setNegativeButton(sr?"Otkaži":"Cancel",getMainExecutor(),(d,i)->{if(nonce.equals(authNonce)){auth=null;authNonce=null;result(nonce,false);}});
                    android.hardware.biometrics.BiometricPrompt prompt=builder.build();
                    android.hardware.biometrics.BiometricPrompt.AuthenticationCallback cb=new android.hardware.biometrics.BiometricPrompt.AuthenticationCallback(){
                        @Override public void onAuthenticationError(int code,CharSequence msg){if(nonce.equals(authNonce)){auth=null;authNonce=null;result(nonce,false);}}
                        @Override public void onAuthenticationSucceeded(android.hardware.biometrics.BiometricPrompt.AuthenticationResult r){
                            if(!nonce.equals(authNonce))return;
                            auth=null; authNonce=null;
                            try{
                                int expected=credential
                                    ? android.hardware.biometrics.BiometricPrompt.AUTHENTICATION_RESULT_TYPE_DEVICE_CREDENTIAL
                                    : android.hardware.biometrics.BiometricPrompt.AUTHENTICATION_RESULT_TYPE_BIOMETRIC;
                                if (r.getAuthenticationType()!=expected || getSystemService(android.app.KeyguardManager.class).isDeviceLocked()) {
                                    result(nonce,false);
                                    return;
                                }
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
                }catch(Exception ignored){if(nonce.equals(authNonce)){auth=null;authNonce=null;result(nonce,false);}}
            });
        }

        @JavascriptInterface public void resumeCapture(){
            runOnUiThread(()->{
                if(captureUntilLock && resumed && !isFinishing() && !isDestroyed() &&
                    !getSystemService(android.app.KeyguardManager.class).isDeviceLocked())
                    getWindow().clearFlags(android.view.WindowManager.LayoutParams.FLAG_SECURE);
            });
        }
        @JavascriptInterface public void screenshotMode(String lang){askCapture(lang,false);}
        @JavascriptInterface public void sessionCapture(String lang){askCapture(lang,true);}
        private void askCapture(String lang,boolean session){
            runOnUiThread(()->{
                if(!resumed || isFinishing() || isDestroyed())return;
                boolean sr="sr".equals(lang);
                final int epoch=captureEpoch;
                boolean secure=(getWindow().getAttributes().flags & android.view.WindowManager.LayoutParams.FLAG_SECURE)!=0;
                if(!secure && captureUntilLock==session){
                    captureTimer.removeCallbacks(protectScreen);protectScreen.run();
                    Toast.makeText(MainActivity.this,sr?"Zaštita uključena":"Screen protected",Toast.LENGTH_SHORT).show();return;
                }
                new android.app.AlertDialog.Builder(MainActivity.this)
                    .setTitle(session?(sr?"Dozvoli do zaključavanja?":"Allow until lock?"):
                        (sr?"Dozvoli snimke na 5 minuta?":"Allow screenshots for 5 minutes?"))
                    .setMessage(session?(sr?"Snimanje i deljenje ekrana mogu otkriti finansijske podatke. Dozvola traje do zaključavanja Monetre ili telefona, ručnog isključivanja ili restarta aplikacije.":"Screen capture may expose financial data. Access ends on app or phone lock, manual cancellation or restart."):
                        sr?"Snimci i deljenje ekrana mogu otkriti finansijske podatke. Zaštita se vraća kada napustiš aplikaciju ili posle 5 minuta. Ponovi ovu radnju da je odmah vratiš.":"Screenshots and sharing may expose financial data. Protection returns on leaving the app or after 5 minutes. Tap again to restore it immediately.")
                    .setNegativeButton(android.R.string.cancel,null)
                    .setPositiveButton(sr?"Dozvoli":"Allow",(dialog,which)->{
                        if(!resumed || isFinishing() || isDestroyed() || epoch!=captureEpoch ||
                            getSystemService(android.app.KeyguardManager.class).isDeviceLocked())return;
                        captureTimer.removeCallbacks(protectScreen);
                        captureUntilLock=session;
                        getWindow().clearFlags(android.view.WindowManager.LayoutParams.FLAG_SECURE);
                        if(!session)captureTimer.postDelayed(protectScreen,300000L);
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
        if(request==3){
            try{
                if(uri==null||!DocumentsContract.isTreeUri(uri))throw new IOException();
                if(!folder().equals(uri.toString()))disconnectFolder();
                getContentResolver().takePersistableUriPermission(uri,3);
                folderPrefs().edit().putString("tree",uri.toString()).apply();
                familyReply("choose","ok");
            }catch(Exception e){familyReply("choose",null);}
            return;
        }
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
        cancelReset();
        resumed=false; captureEpoch++; captureTimer.removeCallbacks(protectScreen);
        // Never allow a snapshot in Recents. Only a still-unlocked session can resume capture.
        getWindow().addFlags(android.view.WindowManager.LayoutParams.FLAG_SECURE);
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
        captureTimer.removeCallbacks(protectScreen);
        familyWorker.shutdownNow();
        web.destroy();
        super.onDestroy();
    }
}
