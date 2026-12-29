package rs.monetra.personal;

import android.app.Activity;
import android.app.AlertDialog;
import android.app.KeyguardManager;
import android.util.AtomicFile;
import android.webkit.JavascriptInterface;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.InetAddress;
import java.net.Proxy;
import java.net.URI;
import java.nio.charset.StandardCharsets;
import javax.net.ssl.HttpsURLConnection;
import org.json.JSONObject;

/** Full only. No WebView networking, custom TLS trust, cookies from JS or URL redirects. */
public final class HouseholdBridge {
    private final Activity activity;
    private final AtomicFile file;
    private String approved;
    private long approvedUntil;
    private final Vault vault = new Vault();
    private String pending, result;
    private static final String ROUTE = "/v1/household";

    HouseholdBridge(Activity activity) {
        this.activity = activity;
        file = new AtomicFile(new File(activity.getNoBackupFilesDir(), "household-v1"));
    }

    private String load() throws Exception {
        if (!file.getBaseFile().exists() && !new File(file.getBaseFile() + ".bak").exists()) return "";
        String clear = vault.open("household", new String(file.readFully(), StandardCharsets.UTF_8));
        if (clear == null || clear.isEmpty()) throw new IllegalStateException();
        return clear;
    }

    @JavascriptInterface public String read() {
        synchronized (HouseholdBridge.class) {
            try { return load(); }
            catch (Exception e) { return null; }
        }
    }

    /** Compare version before committing a local draft or a late network response. */
    @JavascriptInterface public boolean replace(String expected, String value) {
        synchronized (HouseholdBridge.class) {
            FileOutputStream out = null;
            try {
                String previous = load();
                if (!expected.equals(previous.isEmpty() ? "" : new JSONObject(previous).getString("version")))
                    return false;
                if (value.isEmpty()) {
                    file.delete();
                    return load().isEmpty();
                }
                JSONObject next = new JSONObject(value);
                next.getString("version");
                String host = next.getString("origin");
                if (previous.isEmpty()) {
                    if (!host.equals(approved) || android.os.SystemClock.elapsedRealtime() > approvedUntil)
                        return false;
                    approved = null;
                } else {
                    JSONObject prior = new JSONObject(previous);
                    for (String field : new String[]{"origin", "token", "key"})
                        if (!next.getString(field).equals(prior.getString(field))) return false;
                }
                String sealed = vault.seal("household", value);
                if (sealed == null || !value.equals(vault.open("household", sealed))) return false;
                out = file.startWrite();
                out.write(sealed.getBytes(StandardCharsets.UTF_8));
                file.finishWrite(out);
                out = null;
                return load().equals(value);
            } catch (Exception e) {
                if (out != null) file.failWrite(out);
                return false;
            }
        }
    }

    private static boolean validHost(String origin) {
        return origin != null && origin.length() <= 261 &&
            origin.matches("https://([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?[.])+[a-z]{2,63}") &&
            !origin.matches(".*[.](localhost|local|internal|onion|arpa)");
    }

    // A script cannot silently add a new destination. The user approves it in Android
    // before the first durable write. Existing books cannot switch origin or credentials.
    @JavascriptInterface public synchronized boolean authorize(String id, String origin, String lang) {
        if (!validHost(origin) || id == null || !id.matches("[a-f0-9-]{36}") ||
                (pending != null && result == null)) return false;
        pending = id;
        result = null;
        activity.runOnUiThread(() -> {
            if (activity.isFinishing() || activity.isDestroyed() || !activity.hasWindowFocus() ||
                    activity.getSystemService(KeyguardManager.class).isDeviceLocked()) {
                decide(id, origin, false);
                return;
            }
            boolean sr = "sr".equals(lang);
            AlertDialog dialog = new AlertDialog.Builder(activity)
                .setTitle(sr ? "Poverljiv server domaćinstva?" : "Trust household server?")
                .setMessage(origin + (sr ?
                    "\n\nProveri adresu sa vlasnikom. Ovde će se slati kod za pristup i šifrovane zajedničke stavke." :
                    "\n\nVerify the address with the owner. The access code and encrypted shared records will go here."))
                .setPositiveButton(sr ? "Dozvoli" : "Allow", (d,w) -> decide(id, origin,
                    !activity.getSystemService(KeyguardManager.class).isDeviceLocked()))
                .setNegativeButton(sr ? "Otkaži" : "Cancel", (d,w) -> decide(id, origin, false))
                .setOnCancelListener(d -> decide(id, origin, false)).show();
            dialog.getButton(AlertDialog.BUTTON_POSITIVE).setFilterTouchesWhenObscured(true);
        });
        return true;
    }

    private synchronized void decide(String id, String origin, boolean allow) {
        if (!id.equals(pending)) return;
        synchronized (HouseholdBridge.class) {
            approved = allow ? origin : null;
            approvedUntil = android.os.SystemClock.elapsedRealtime() + 10000;
        }
        result = allow ? "yes" : "no";
    }

    private static boolean validBody(JSONObject r) throws Exception {
        String action = r.getString("action");
        if (!r.getString("token").matches("[0-9a-f]{64}")) return false;
        String uuid = "[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}";
        switch (action) {
            case "create": case "join":
                return r.length() == 3 && r.getString("proof").matches("[a-f0-9]{64}");
            case "cancel": return r.length() == 2;
            case "revoke": case "remove":
                return r.length() == 3 && r.getString("target").matches(uuid);
            case "invite":
                return r.length() == 5 && r.getString("proof").matches("[a-f0-9]{64}") &&
                    r.getString("role").matches("owner|editor|viewer") && r.has("target") &&
                    (r.isNull("target") || r.getString("target").matches(uuid));
            case "sync":
                if (r.length() != 4 || !r.has("write") || !(r.get("since") instanceof Number)) return false;
                if (r.isNull("write")) return true;
                JSONObject write = r.getJSONObject("write");
                return write.length() == 4 && write.getString("id").matches(uuid) &&
                    write.getString("op").matches(uuid) && write.get("base") instanceof Number &&
                    write.getString("box").matches("[a-f0-9]{58,4096}");
            default: return false;
        }
    }

    @JavascriptInterface public synchronized boolean start(String id, String origin, String body) {
        if (pending != null && result == null) return false;
        try {
            if (!id.matches("[a-f0-9-]{36}") || body.length() > 16384 || !validHost(origin) ||
                activity.getSystemService(KeyguardManager.class).isDeviceLocked()) return false;
            URI url = new URI(origin + ROUTE);
            if (url.getHost() == null) return false;
            JSONObject request = new JSONObject(body);
            if (!validBody(request)) return false;
            synchronized (HouseholdBridge.class) {
                JSONObject state = new JSONObject(load());
                if (!origin.equals(state.getString("origin")) ||
                    !request.getString("token").equals(state.getString("token"))) return false;
            }
            String checkedBody = request.toString();
            pending = id;
            result = null;
            new Thread(() -> {
                String reply;
                try { reply = post(url, checkedBody); }
                catch (Exception e) { reply = ""; }
                synchronized (HouseholdBridge.this) { result = reply; }
            }, "household-sync").start();
            return true;
        } catch (Exception e) { return false; }
    }

    @JavascriptInterface public synchronized String poll(String id) {
        if (!id.equals(pending)) return "";
        if (result == null) return null;
        String reply = result;
        pending = null;
        result = null;
        return reply;
    }

    private static String post(URI url, String body) throws Exception {
        for (InetAddress ip : InetAddress.getAllByName(url.getHost())) {
            byte[] address = ip.getAddress();
            if (ip.isAnyLocalAddress() || ip.isLoopbackAddress() || ip.isLinkLocalAddress() ||
                ip.isSiteLocalAddress() || ip.isMulticastAddress() ||
                (address.length == 16 && (address[0] & 0xfe) == 0xfc) ||
                (address.length == 4 && (address[0] == 0 || (address[0] & 255) >= 240 ||
                    (address[0] == 100 && (address[1] & 0xc0) == 64)))) return "";
        }
        HttpsURLConnection c = (HttpsURLConnection) url.toURL().openConnection(Proxy.NO_PROXY);
        try {
            c.setInstanceFollowRedirects(false);
            c.setUseCaches(false);
            c.setConnectTimeout(8000);
            c.setReadTimeout(12000);
            c.setRequestMethod("POST");
            c.setDoOutput(true);
            c.setRequestProperty("Content-Type", "application/json");
            c.setRequestProperty("Accept-Encoding", "identity");
            byte[] bytes = body.getBytes(StandardCharsets.UTF_8);
            c.setFixedLengthStreamingMode(bytes.length);
            try (OutputStream out = c.getOutputStream()) { out.write(bytes); }
            if (c.getResponseCode() != 200 || c.getContentType() == null ||
                !"application/json".equalsIgnoreCase(c.getContentType().split(";")[0].trim())) return "";
            try (InputStream in = c.getInputStream()) {
                ByteArrayOutputStream buf = new ByteArrayOutputStream();
                byte[] block = new byte[8192];
                int n;
                long start = android.os.SystemClock.elapsedRealtime();
                while ((n = in.read(block)) != -1) {
                    if (buf.size() + n > 524288 || android.os.SystemClock.elapsedRealtime() - start > 20000)
                        return "";
                    buf.write(block, 0, n);
                }
                return buf.toString("UTF-8");
            }
        } finally { c.disconnect(); }
    }
}
