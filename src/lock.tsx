import { vault, seal, unseal } from "./vault";
import { useEffect, useState, type ReactNode } from "react";
import { Fingerprint } from "lucide-react";
import { uid } from "./model";
import { useApp } from "./ui";
const key = "finance:screen:" + location.pathname;
const locked = () => !!localStorage.getItem(key);
async function digest(pin: string, salt: string) {
  const encode = new TextEncoder();
  const secret = await crypto.subtle.importKey(
    "raw",
    encode.encode(pin),
    "PBKDF2",
    false,
    ["deriveBits"],
  );
  const bits = await crypto.subtle.deriveBits(
    {
      name: "PBKDF2",
      iterations: 600000,
      salt: encode.encode(salt),
      hash: "SHA-256",
    },
    secret,
    256,
  );
  return btoa(String.fromCharCode(...new Uint8Array(bits)));
}
async function check(pin: string) {
  const now = Date.now(),
    delay = Number(localStorage.getItem(key + ":until"));
  if (delay > now || !/^[0-9]{6,12}$/.test(pin)) return false;
  const raw = localStorage.getItem(key) || "";
  const record = raw.startsWith("sealed:")
    ? unseal("screen", raw.slice(7))
    : raw;
  const [salt, value] = record.split(":");
  const n = Math.min(12, Number(localStorage.getItem(key + ":n") || 0) + 1);
  localStorage.setItem(key + ":n", String(n));
  if (n >= 3)
    localStorage.setItem(
      key + ":until",
      String(now + Math.min(300000, 1000 * 2 ** (n - 3))),
    );
  if (value !== (await digest(pin, salt)) || raw !== localStorage.getItem(key))
    return false;
  if (vault() && !raw.startsWith("sealed:"))
    localStorage.setItem(key, "sealed:" + seal("screen", record));
  localStorage.removeItem(key + ":n");
  localStorage.removeItem(key + ":until");
  return true;
}
const bio = key + ":bio",
  timeout = key + ":delay";
function promptUser(enroll = false, credential = false) {
  return new Promise<boolean>((resolve) => {
    const native = window.MonetraNative;
    if (!native?.authenticate || window.monetraAuth) return resolve(false);
    const nonce = Array.from(crypto.getRandomValues(new Uint8Array(16)), (x) =>
      x.toString(16).padStart(2, "0"),
    ).join("");
    const timer = setTimeout(() => window.monetraAuth?.(nonce, false), 60000);
    window.monetraAuth = (n, ok) => {
      if (n === nonce) {
        clearTimeout(timer);
        delete window.monetraAuth;
        resolve(ok && !document.hidden);
      }
    };
    native.authenticate(
      nonce,
      enroll,
      credential,
      localStorage.getItem("ui-lang") || "sr",
    );
  });
}
export function LockSettings() {
  const { l } = useApp(),
    [enabled, set] = useState(locked),
    [active, toggle] = useState(!!localStorage.getItem(bio));
  return (
    <section>
      <h2>{l("Zaključavanje ekrana", "Screen lock")}</h2>
      <p>
        {l(
          "PIN je lokalna zaštita prikaza. Ne šifruje bazu i nije deo kopije. Aplikacija se zaključava pri otvaranju i nakon izabranog vremena u pozadini.",
          "PIN protects the display only. It does not encrypt data and is excluded from backups. Locks on startup and after the selected background delay.",
        )}
      </p>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          const form = e.currentTarget,
            f = new FormData(form, (e.nativeEvent as SubmitEvent).submitter),
            pin = String(f.get("pin"));
          if (enabled) {
            if (!(await check(pin)))
              return alert(l("Pogrešan PIN", "Incorrect PIN"));
            if (f.get("action") === "bio") {
              if (!active && !(await promptUser(true)))
                return alert(
                  l("Biometrija nije potvrđena", "Biometrics not verified"),
                );
              if (active) localStorage.removeItem(bio);
              else localStorage.setItem(bio, "1");
              toggle(!active);
              form.reset();
              return;
            }
            localStorage.removeItem(bio);
            toggle(false);
            localStorage.removeItem(timeout);
            localStorage.removeItem(key);
          } else {
            if (pin !== f.get("again"))
              return alert(l("PIN se ne poklapa", "PIN mismatch"));
            localStorage.setItem(timeout, "30");
            const salt = uid();
            const record = salt + ":" + (await digest(pin, salt));
            localStorage.setItem(
              key,
              vault() ? "sealed:" + seal("screen", record) : record,
            );
          }
          form.reset();
          set(locked());
        }}
      >
        {!crypto.subtle && (
          <p>
            {l(
              "Web Crypto nije dostupan na ovom uređaju.",
              "Web Crypto is unavailable on this device.",
            )}
          </p>
        )}
        <Pin />
        {!enabled && <Pin repeat />}
        {enabled && window.MonetraNative?.available && (
          <>
            <small>
              {l(
                "Unesi Monetra PIN za promenu zaštite. Biometrija uključuje i otključavanje sistemskim PIN-om ili šablonom.",
                "Enter Monetra PIN to change protection. Biometrics also allows device credentials.",
              )}
            </small>
            {active || window.MonetraNative.available() ? (
              <button name="action" value="bio">
                <Fingerprint />
                {active
                  ? l("Isključi biometriju", "Disable biometrics")
                  : l("Uključi biometriju", "Enable biometrics")}
              </button>
            ) : (
              <p>
                {l(
                  "Potrebni su Android 11 i registrovana jaka biometrija.",
                  "Requires Android 11 and enrolled strong biometrics.",
                )}
              </p>
            )}
          </>
        )}
        <button name="action" value="disable" disabled={!crypto.subtle}>
          {enabled
            ? l("Isključi PIN", "Disable PIN")
            : l("Uključi PIN", "Enable PIN")}
        </button>
      </form>
      {enabled && (
        <label>
          {l("Zaključaj u pozadini", "Lock in background")}
          <select
            defaultValue={localStorage.getItem(timeout) || "0"}
            onChange={(e) => localStorage.setItem(timeout, e.target.value)}
          >
            {[0, 30, 60, 300, 900].map((n) => (
              <option key={n} value={n}>
                {n === 0
                  ? l("Odmah", "Immediately")
                  : n === 30
                    ? "30 s"
                    : n / 60 + " min"}
              </option>
            ))}
          </select>
        </label>
      )}
    </section>
  );
}
function Pin({ repeat = false }) {
  return (
    <input
      required
      pattern="[0-9]{6,12}"
      minLength={6}
      maxLength={12}
      inputMode="numeric"
      type="password"
      name={repeat ? "again" : "pin"}
      autoComplete="off"
      placeholder={repeat ? "PIN × 2" : "PIN (6–12)"}
    />
  );
}
export function Gate({ children }: { children: ReactNode }) {
  const [show, set] = useState(locked),
    [ever, setEver] = useState(!locked()),
    [error, fail] = useState(false),
    [checking, setChecking] = useState(false),
    [attempts, setAttempts] = useState(0);
  useEffect(() => {
    let timer = 0;
    const reset = () => {
      clearTimeout(timer);
      timer = window.setTimeout(visibilityLock, 300000);
    };
    reset();
    const inputs = ["keydown", "pointerdown", "scroll"];
    inputs.forEach((k) => window.addEventListener(k, reset));
    let away = 0;
    function background() {
      if (!locked() || away) return;
      away = Date.now();
      clearTimeout(timer);
      const delay = Number(localStorage.getItem(timeout)) * 1000;
      if (!delay) visibilityLock();
      else timer = window.setTimeout(visibilityLock, delay);
    }
    function resume() {
      if (
        away &&
        Date.now() - away >= Number(localStorage.getItem(timeout)) * 1000
      )
        visibilityLock();
      away = 0;
      reset();
    }
    function visibility() {
      if (document.hidden) background();
      else resume();
    }
    window.addEventListener("monetra-lock", visibilityLock);
    window.addEventListener("monetra-resume", resume);
    window.addEventListener("monetra-background", background);
    function visibilityLock() {
      if (locked()) {
        window.MonetraNative?.protect?.();
        document
          .querySelector("dialog[open]")
          ?.dispatchEvent(new Event("cancel"));
        set(true);
      }
    }
    document.addEventListener("visibilitychange", visibility);
    return () => {
      clearTimeout(timer);
      inputs.forEach((k) => window.removeEventListener(k, reset));
      document.removeEventListener("visibilitychange", visibility);
      window.removeEventListener("monetra-background", background);
      window.removeEventListener("monetra-lock", visibilityLock);
      window.removeEventListener("monetra-resume", resume);
    };
  }, []);
  return (
    <>
      {ever && (
        <div data-ledger="" hidden={show} inert={show}>
          {children}
        </div>
      )}
      {show && (
        <main>
          <section>
            <h2>
              <img width="36" alt="" src="./192.png" /> Monetra
            </h2>
            {localStorage.getItem(bio) &&
              window.MonetraNative?.authenticate &&
              [false, true].map((device) => (
                <button
                  key={String(device)}
                  disabled={checking}
                  onClick={async () => {
                    setChecking(true);
                    try {
                      if (await promptUser(false, device)) {
                        setEver(true);
                        set(false);
                        fail(false);
                      } else
                        alert(
                          localStorage.getItem("ui-lang") === "en"
                            ? "Not verified. Use Monetra PIN."
                            : "Nije potvrđeno. Koristi Monetra PIN.",
                        );
                    } finally {
                      setChecking(false);
                    }
                  }}
                >
                  <Fingerprint />
                  {localStorage.getItem("ui-lang") === "en"
                    ? device
                      ? "Device lock"
                      : "Unlock"
                    : device
                      ? "Zaključavanje uređaja"
                      : "Otključaj"}
                </button>
              ))}
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const form = e.currentTarget;
                if (checking) return;
                setChecking(true);
                try {
                  if (attempts >= 3)
                    await new Promise((r) =>
                      setTimeout(
                        r,
                        Math.min(30000, 1000 * 2 ** Math.min(attempts - 2, 5)),
                      ),
                    );
                  if (
                    (await check(String(new FormData(form).get("pin")))) &&
                    !document.hidden
                  ) {
                    fail(false);
                    setAttempts(0);
                    setEver(true);
                    set(false);
                  } else {
                    form.reset();
                    fail(true);
                    setAttempts((a) => a + 1);
                  }
                } catch {
                  fail(true);
                } finally {
                  setChecking(false);
                }
              }}
            >
              <Pin />
              {error && <p className="out">Pogrešan PIN / Incorrect PIN</p>}
              <button disabled={checking} className="primary">
                PIN →
              </button>
            </form>
          </section>
        </main>
      )}
    </>
  );
}
