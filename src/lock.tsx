import { vault, seal, unseal } from "./vault";
import { useRef, useEffect, useState, type ReactNode } from "react";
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
export function LockSettings() {
  const { l } = useApp(),
    [enabled, set] = useState(locked);
  return (
    <section>
      <h2>{l("Zaključavanje ekrana", "Screen lock")}</h2>
      <p>
        {l(
          "PIN je lokalna zaštita prikaza. Ne šifruje bazu i nije deo kopije. Aplikacija se zaključava pri otvaranju i odlasku u pozadinu.",
          "PIN protects the display only. It does not encrypt data and is excluded from backups. Locks on startup and backgrounding.",
        )}
      </p>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          const form = e.currentTarget,
            f = new FormData(form),
            pin = String(f.get("pin"));
          if (enabled) {
            if (!(await check(pin)))
              return alert(l("Pogrešan PIN", "Incorrect PIN"));
            localStorage.removeItem(key);
          } else {
            if (pin !== f.get("again"))
              return alert(l("PIN se ne poklapa", "PIN mismatch"));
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
        <button disabled={!crypto.subtle}>
          {enabled
            ? l("Isključi PIN", "Disable PIN")
            : l("Uključi PIN", "Enable PIN")}
        </button>
      </form>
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
  const lockGeneration = useRef(0);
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
    function visibility() {
      if (document.hidden) visibilityLock();
    }
    window.addEventListener("monetra-background", visibilityLock);
    function visibilityLock() {
      lockGeneration.current++;
      if (locked()) {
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
      window.removeEventListener("monetra-background", visibilityLock);
    };
  }, []);
  return (
    <>
      {ever && (
        <div hidden={show} inert={show}>
          {children}
        </div>
      )}
      {show && (
        <main>
          <section>
            <h2>Monetra</h2>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const form = e.currentTarget;
                if (checking) return;
                const generation = lockGeneration.current;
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
                    generation === lockGeneration.current &&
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
