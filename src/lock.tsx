import { vault, seal, unseal } from "./vault";
import { useEffect, useState, type ReactNode } from "react";
import { Fingerprint } from "lucide-react";
import { uid } from "./model";
import { useApp } from "./ui";
const key = "finance:screen:" + location.pathname;
const locked = () => !!localStorage.getItem(key);
// Results started before a fresh lock must never open the next session.
let lockSequence = 0;
let cancelPrompt: (() => void) | undefined;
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
    const cancel = () => window.monetraAuth?.(nonce, false);
    cancelPrompt = cancel;
    const timer = setTimeout(cancel, 60000);
    window.monetraAuth = (n, ok) => {
      if (n === nonce) {
        clearTimeout(timer);
        cancelPrompt = undefined;
        delete window.monetraAuth;
        resolve(ok && !document.hidden);
      }
    };
    try {
      native.authenticate(nonce, enroll, credential, localStorage.getItem("ui-lang") || "sr");
    } catch {
      cancel();
    }
  });
}
async function writePin(pin: string, expected: string | null) {
  const start = lockSequence;
  const salt = uid();
  const record = salt + ":" + (await digest(pin, salt));
  if (start !== lockSequence || document.hidden || document.querySelector("[data-ledger][inert]") ||
      localStorage.getItem(key) !== expected) throw Error("Screen changed");
  localStorage.setItem(key, vault() ? "sealed:" + seal("screen", record) : record);
}
export function LockSettings() {
  const { l } = useApp(),
    [enabled, set] = useState(locked),
    [changing, change] = useState(false),
    [message, tell] = useState(""),
    [busy, wait] = useState(false),
    [active, toggle] = useState(!!localStorage.getItem(bio));
  return (
    <section id="notice-protection" tabIndex={-1}>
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
          if (busy) return;
          const start = lockSequence;
          tell("");
          wait(true);
          try {
            if (enabled) {
              if (!(await check(pin)))
                return tell(l("Pogrešan PIN ili sačekaj pre novog pokušaja.", "Incorrect PIN or try again later."));
              if (start !== lockSequence || document.hidden || !form.isConnected || form.closest("[inert]")) return;
              if (changing) {
                const next = String(f.get("nextPin"));
                if (next !== f.get("again") || !/^[0-9]{6,12}$/.test(next))
                  return tell(l("Novi PIN se ne poklapa", "New PIN mismatch"));
                const old = localStorage.getItem(key);
                if (!old) return;
                await writePin(next, old);
                change(false);
                tell(l("PIN je promenjen", "PIN changed"));
              } else if (f.get("action") === "bio") {
                if (!active && !(await promptUser(true)))
                  return tell(l("Biometrija nije potvrđena", "Biometrics not verified"));
                if (start !== lockSequence || !form.isConnected || form.closest("[inert]") || !locked()) return;
                if (active) localStorage.removeItem(bio);
                else localStorage.setItem(bio, "1");
                toggle(!active);
              } else if (f.get("action") === "disable") {
                localStorage.removeItem(bio);
                toggle(false);
                localStorage.removeItem(timeout);
                localStorage.removeItem(key);
              }
            } else {
              if (pin !== f.get("again"))
                return tell(l("PIN se ne poklapa", "PIN mismatch"));
              localStorage.setItem(timeout, "30");
              await writePin(pin, null);
            }
            form.reset();
            set(locked());
          } catch {
            tell(l("Zaštita nije promenjena.", "Protection was not changed."));
          } finally {
            wait(false);
          }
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
        {changing && (
          <label>
            {l("Novi PIN", "New PIN")}
            <Pin name="nextPin" />
          </label>
        )}
        {(!enabled || changing) && <Pin repeat />}
        {enabled && (
          <button type="button" disabled={busy} onClick={(e) => {
            e.currentTarget.form?.reset();
            tell("");
            change(!changing);
          }}>
            {changing ? l("Otkaži", "Cancel") : l("Promeni PIN", "Change PIN")}
          </button>
        )}
        {message && <p role="status">{message}</p>}
        {enabled && !changing && window.MonetraNative?.available && (
          <>
            <small>
              {l(
                "Unesi Monetra PIN za promenu zaštite. Biometrija uključuje i otključavanje sistemskim PIN-om ili šablonom.",
                "Enter Monetra PIN to change protection. Biometrics also allows device credentials.",
              )}
            </small>
            {active || window.MonetraNative.available() ? (
              <button name="action" value="bio" disabled={busy}>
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
        <button name="action" value={changing ? "change" : "disable"} disabled={busy || !crypto.subtle}>
          {changing ? l("Sačuvaj novi PIN", "Save new PIN") : enabled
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
function Pin({ repeat = false, name = "pin" }) {
  return (
    <input
      required
      pattern="[0-9]{6,12}"
      minLength={6}
      maxLength={12}
      inputMode="numeric"
      type="password"
      name={repeat ? "again" : name}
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
    let away = 0;
    const reset = () => {
      if (away || document.hidden) return;
      clearTimeout(timer);
      timer = window.setTimeout(visibilityLock, 300000);
    };
    reset();
    const inputs = ["keydown", "pointerdown", "scroll"];
    inputs.forEach((k) => window.addEventListener(k, reset));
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
      else if (!document.hidden && !document.querySelector("[data-ledger][inert]"))
        window.MonetraNative?.resumeCapture?.();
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
      ++lockSequence;
      cancelPrompt?.();
      window.MonetraNative?.protect?.();
      if (locked()) {
        document.querySelectorAll<HTMLInputElement>('input[type="password"]').forEach((el) => { el.value = ""; });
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
                    const start = lockSequence;
                    setChecking(true);
                    try {
                      const verified = await promptUser(false, device);
                      if (start !== lockSequence || document.hidden) return;
                      if (verified) {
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
                const start = lockSequence;
                setChecking(true);
                try {
                  if (attempts >= 3)
                    await new Promise((r) =>
                      setTimeout(
                        r,
                        Math.min(30000, 1000 * 2 ** Math.min(attempts - 2, 5)),
                      ),
                    );
                  if (start !== lockSequence || document.hidden) return;
                  const verified = await check(String(new FormData(form).get("pin")));
                  if (start !== lockSequence || document.hidden) return;
                  if (verified) {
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
              {error && <p className="out" role="alert">
                {localStorage.getItem("ui-lang") === "en"
                  ? "Incorrect PIN or try again later."
                  : "Pogrešan PIN ili sačekaj pre novog pokušaja."}
              </p>}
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
