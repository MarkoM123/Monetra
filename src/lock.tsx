import { vault, seal, unseal } from "./vault";
import { useCallback, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { Fingerprint, LockKeyhole, ScanFace, Smartphone, ArrowRight } from "lucide-react";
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
    const cancel = () => {
      window.monetraAuth?.(nonce, false);
      try { native.cancelAuthentication?.(nonce); } catch { /* Android may already have closed the prompt. */ }
    };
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
                else {
                  localStorage.setItem(bio, "1");
                  localStorage.offered = "1";
                }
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
                "Uz tvoj pristanak Android automatski pokreće proveru lica ili otiska pri otvaranju zaključane Monetre. Možeš koristiti i zaključavanje uređaja. Za promenu zaštite unesi Monetra PIN.",
                "Once enabled, Android starts face or fingerprint verification when you open a locked Monetra. Device credentials are also available. Enter your Monetra PIN to change protection.",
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
    [attempts, setAttempts] = useState(0),
    [notice, notify] = useState<"cancel" | "missing" | "">(""),
    [request, setRequest] = useState<"bio" | "device" | "pin" | "">("");
  const atGate = useRef(show);
  const armed = useRef(show);
  const busy = useRef(false);
  const l = (sr: string, en: string) => localStorage.getItem("ui-lang") === "en" ? en : sr;
  const enrolled = Boolean(localStorage.getItem(bio) && window.MonetraNative?.authenticate);
  const enter = useCallback(() => {
    armed.current = false;
    atGate.current = false;
    setAttempts(0);
    setEver(true);
    set(false);
    fail(false);
    notify("");
  }, []);
  const verify = useCallback(async (device: boolean, automatic = false) => {
    const native = window.MonetraNative;
    if (!atGate.current || !locked() || document.hidden || busy.current ||
        !localStorage.getItem(bio) || !native?.authenticate ||
        (automatic && !armed.current)) return;
    try {
      // A WebView may finish loading before the Activity has window focus.
      if (native.canPrompt && !native.canPrompt()) return;
      armed.current = false;
      if (!device && native.available && !native.available()) {
        notify("missing");
        return;
      }
    } catch {
      armed.current = false;
      notify("missing");
      return;
    }
    const start = lockSequence;
    busy.current = true;
    setChecking(true);
    setRequest(device ? "device" : "bio");
    notify("");
    fail(false);
    try {
      const verified = await promptUser(false, device);
      if (start !== lockSequence || document.hidden || !atGate.current) return;
      if (verified) enter();
      else notify("cancel");
    } finally {
      busy.current = false;
      setChecking(false);
      setRequest("");
    }
  }, [enter]);
  useLayoutEffect(() => {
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
      // Device credentials can pause the Activity while our prompt is active.
      if (atGate.current && window.monetraAuth) return;
      away = Date.now();
      if (atGate.current) armed.current = true;
      clearTimeout(timer);
      const delay = Number(localStorage.getItem(timeout)) * 1000;
      if (!delay) visibilityLock();
      else timer = window.setTimeout(visibilityLock, delay);
    }
    function ready() {
      if (!away && !document.hidden) void verify(false, true);
    }
    function resume() {
      if (document.hidden) return;
      if (
        away &&
        Date.now() - away >= Number(localStorage.getItem(timeout)) * 1000
      )
        visibilityLock();
      else if (!atGate.current && !document.querySelector("[data-ledger][inert]"))
        window.MonetraNative?.resumeCapture?.();
      away = 0;
      reset();
      ready();
    }
    function visibility() {
      if (document.hidden) background();
      else resume();
    }
    window.addEventListener("monetra-ready", ready);
    window.addEventListener("monetra-lock", visibilityLock);
    window.addEventListener("monetra-resume", resume);
    window.addEventListener("monetra-background", background);
    function visibilityLock() {
      ++lockSequence;
      cancelPrompt?.();
      window.MonetraNative?.protect?.();
      if (locked()) {
        atGate.current = true;
        armed.current = true;
        fail(false);
        notify("");
        document.querySelectorAll<HTMLInputElement>('input[type="password"]').forEach((el) => { el.value = ""; });
        document
          .querySelector("dialog[open]")
          ?.dispatchEvent(new Event("cancel"));
        set(true);
      }
    }
    document.addEventListener("visibilitychange", visibility);
    ready();
    return () => {
      window.removeEventListener("monetra-ready", ready);
      clearTimeout(timer);
      inputs.forEach((k) => window.removeEventListener(k, reset));
      document.removeEventListener("visibilitychange", visibility);
      window.removeEventListener("monetra-background", background);
      window.removeEventListener("monetra-lock", visibilityLock);
      window.removeEventListener("monetra-resume", resume);
    };
  }, [verify]);
  return (
    <>
      {ever && (
        <div data-ledger="" hidden={show} inert={show}>
          {children}
        </div>
      )}
      {show && (
        <main className="lockScreen" lang={l("sr-Latn", "en")}
          data-theme={localStorage.getItem("ui-theme") || "system"}>
          <div className="lockPanel">
            <div className="lockBrand"><img width="40" height="40" alt="" src="./192.png" />Monetra</div>
            <div className="lockSymbol" data-waiting={request === "bio"} aria-hidden="true">
              {enrolled ? <ScanFace size={46} strokeWidth={1.5} /> : <LockKeyhole size={38} strokeWidth={1.6} />}
            </div>
            <h1>{l("Dobro došli", "Welcome back")}</h1>
            <p role="status" aria-live="polite">
              {request === "bio" ? l("Potvrdi lice ili otisak prsta.", "Verify your face or fingerprint.")
               : request === "device" ? l("Potvrdi zaključavanje uređaja.", "Confirm your device credentials.")
               : notice === "missing" ? l("Biometrija nije dostupna. Unesi Monetra PIN.", "Biometrics unavailable. Enter your Monetra PIN.")
               : notice === "cancel" ? l("Pokušaj ponovo ili unesi Monetra PIN.", "Try again or enter your Monetra PIN.")
               : enrolled ? l("Otključaj svoje finansije.", "Unlock your finances.")
               : l("Za nastavak unesi Monetra PIN.", "Enter your Monetra PIN to continue.")}
            </p>
            {request !== "bio" && request !== "device" && (
              <>
                {enrolled && (
                  <button type="button" className="unlockBio" aria-label={l("Otključaj", "Unlock")}
                    disabled={checking} onClick={() => void verify(false)}>
                    <Fingerprint size={23} />
                    {l("Otključaj", "Unlock")}
                  </button>
                )}
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    const form = e.currentTarget;
                    if (busy.current || !atGate.current) return;
                    armed.current = false;
                    busy.current = true;
                    notify("");
                    setRequest("pin");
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
                        enter();
                      } else {
                        form.reset();
                        fail(true);
                        setAttempts((a) => a + 1);
                      }
                    } catch {
                      fail(true);
                    } finally {
                      busy.current = false;
                      setRequest("");
                      setChecking(false);
                    }
                  }}
                >
                  <label className="lockPin">
                    <span>Monetra PIN</span>
                    <Pin />
                  </label>
                  {error && <p className="out" role="alert">
                    {localStorage.getItem("ui-lang") === "en"
                      ? "Incorrect PIN or try again later."
                      : "Pogrešan PIN ili sačekaj pre novog pokušaja."}
                  </p>}
                  <button disabled={checking} className="primary">
                    {l("Nastavi PIN-om", "Continue with PIN")} <ArrowRight size={18} />
                  </button>
                </form>
                {enrolled && (
                  <button type="button" className="unlockDevice" disabled={checking}
                    onClick={() => void verify(true)}>
                    <Smartphone size={17} />{l("Zaključavanje uređaja", "Device lock")}
                  </button>
                )}
              </>
            )}
          </div>
        </main>
      )}
    </>
  );
}
