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

/** Serves only the bundled web app. The APK requests no network or storage permissions. */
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
            return !HOME.equals(req.getUrl().buildUpon().fragment(null).build().toString());
        }

        @Override public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest req) {
            Uri url = req.getUrl();
            String path = url.getPath();
            if (!"https".equals(url.getScheme()) || !"appassets.androidplatform.net".equals(url.getAuthority())
                    || path == null || !path.matches("/(assets/)?[A-Za-z0-9_-]+[.](js|css|png|webmanifest|html)"))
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
        web = new WebView(this);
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
        web.addJavascriptInterface(new BankBridge(this), "BankInbox");
        web.addJavascriptInterface(new Documents(), "MonetraNative");
        web.loadUrl(HOME);
    }

    public final class Documents {
        @JavascriptInterface public void print() {
            runOnUiThread(() -> {
                PrintManager manager = getSystemService(PrintManager.class);
                if (manager != null) manager.print("Monetra", web.createPrintDocumentAdapter("Monetra"), null);
            });
        }
        @JavascriptInterface public void save(String body, String ext) {
            if (body == null || !("json".equals(ext) || "csv".equals(ext))) return;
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

    @Override protected void onPause() {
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
        web.destroy();
        super.onDestroy();
    }
}
