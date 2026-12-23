package rs.monetra.personal;

import android.webkit.JavascriptInterface;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.net.URL;
import java.time.LocalDate;
import javax.net.ssl.HttpsURLConnection;

/** Only requests a public exchange table. No caller-controlled host, headers or body. */
public final class ExchangeRates {
    private volatile String result = "";
    private boolean busy;
    @JavascriptInterface public synchronized boolean start(String date) {
        if (busy || date == null || !date.matches("[0-9]{4}-[0-9]{2}-[0-9]{2}")) return false;
        final LocalDate end;
        try { end = LocalDate.parse(date); } catch (Exception invalid) { return false; }
        busy = true;
        result = "";
        new Thread(() -> {
            HttpsURLConnection connection = null;
            String value = "[]";
            try {
                URL url = new URL("https://api.frankfurter.dev/v2/rates?base=EUR&quotes=RSD,USD,CHF,GBP&from=" + end.minusDays(7) + "&to=" + end);
                connection = (HttpsURLConnection)url.openConnection();
                connection.setInstanceFollowRedirects(false);
                connection.setConnectTimeout(6000);
                connection.setReadTimeout(6000);
                connection.setUseCaches(false);
                if (connection.getResponseCode() == 200) {
                    try (InputStream stream = connection.getInputStream()) {
                        ByteArrayOutputStream data = new ByteArrayOutputStream();
                        byte[] buffer = new byte[4096];
                        int n;
                        while ((n = stream.read(buffer)) != -1) {
                            if (data.size()+n > 65536) throw new java.io.IOException();
                            data.write(buffer,0,n);
                        }
                        value = data.toString("UTF-8");
                    }
                }
            } catch (Exception ignored) {
                value = "[]";
            } finally {
                if (connection != null) connection.disconnect();
                synchronized (ExchangeRates.this) { result = value; busy = false; }
            }
        }).start();
        return true;
    }
    @JavascriptInterface public String read() { return result; }
}
