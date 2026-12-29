package rs.monetra.personal;

import android.util.Base64;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.lang.ref.WeakReference;
import java.net.URL;
import java.time.LocalDate;
import java.util.concurrent.atomic.AtomicBoolean;
import javax.net.ssl.HttpsURLConnection;

/** Full edition only. No arbitrary addresses, headers, bodies, redirects or WebView network access. */
final class RateBridge {
    private static final int LIMIT = 8192;
    private final WeakReference<WebView> page;
    private final AtomicBoolean active = new AtomicBoolean();

    RateBridge(WebView web) {
        page = new WeakReference<>(web);
    }

    @JavascriptInterface
    public boolean request(String day, String nonce) {
        if (nonce == null || !nonce.matches("[0-9a-f-]{36}") ||
            day == null || !day.matches("[0-9]{4}-[0-9]{2}-[0-9]{2}")) return false;
        try {
            LocalDate date = LocalDate.parse(day);
            if (date.getYear() < 2002 || date.isAfter(LocalDate.now())) return false;
        } catch (RuntimeException badDate) {
            return false;
        }
        if (!active.compareAndSet(false, true)) return false;
        new Thread(() -> {
            String encoded = "";
            try {
                encoded = Base64.encodeToString(download(day), Base64.NO_WRAP);
            } catch (IOException | RuntimeException unavailable) {
                // A failed lookup leaves stored values alone. Never log requests or responses.
            } finally {
                active.set(false);
            }
            // Only a checked nonce and base64 characters can enter the callback.
            String script = "window.monetraRate?.('" + nonce + "','" + encoded + "')";
            WebView web = page.get();
            if (web != null) web.post(() -> {
                if (web.isAttachedToWindow()) web.evaluateJavascript(script, null);
            });
        }, "MonetraRates").start();
        return true;
    }

    private static byte[] download(String day) throws IOException {
        URL url = new URL("https://api.frankfurter.dev/v2/providers/nbs/rates" +
            "?base=EUR&quotes=RSD,USD,CHF,GBP&date=" + day);
        HttpsURLConnection connection = (HttpsURLConnection) url.openConnection();
        try {
            connection.setInstanceFollowRedirects(false);
            connection.setUseCaches(false);
            connection.setConnectTimeout(5000);
            connection.setReadTimeout(7000);
            connection.setRequestProperty("Accept", "application/json");
            if (connection.getResponseCode() != 200 ||
                !"application/json".equalsIgnoreCase(String.valueOf(connection.getContentType()).split(";")[0].trim()) ||
                connection.getContentLength() > LIMIT) throw new IOException();
            try (InputStream in = connection.getInputStream()) {
                ByteArrayOutputStream result = new ByteArrayOutputStream();
                byte[] buffer = new byte[1024];
                int count;
                while ((count = in.read(buffer)) != -1) {
                    if (result.size() + count > LIMIT) throw new IOException();
                    result.write(buffer, 0, count);
                }
                return result.toByteArray();
            }
        } finally {
            connection.disconnect();
        }
    }
}
