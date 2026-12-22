import { useEffect, useState, type ReactNode } from "react";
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
  const [salt, value] = (localStorage.getItem(key) || "").split(":");
  return value === (await digest(pin, salt));
}
export function LockSettings() {
  const { l } = useApp(),
    [enabled, set] = useState(locked);
  return (
    <section>
      <h2>{l("Zaključavanje ekrana", "Screen lock")}</h2>
      <p>
        {l(
          "PIN je lokalna zaštita prikaza. Ne šifruje bazu i nije deo kopije. Aplikacija se zaključava pri otvaranju i nakon minuta u pozadini.",
          "PIN protects the display only. It does not encrypt data and is excluded from backups. Locks on startup and after a minute in the background.",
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
            const salt = crypto.randomUUID();
            localStorage.setItem(key, salt + ":" + (await digest(pin, salt)));
          }
          form.reset();
          set(locked());
        }}
      >
        <Pin />
        {!enabled && <Pin repeat />}
        <button>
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
  const [show, set] = useState(locked),
    [error, fail] = useState(false);
  useEffect(() => {
    let hidden = 0;
    function visibility() {
      if (document.hidden) hidden = Date.now();
      else if (hidden && Date.now() - hidden >= 60000) set(locked());
    }
    document.addEventListener("visibilitychange", visibility);
    return () => document.removeEventListener("visibilitychange", visibility);
  }, []);
  if (!show) return children;
  return (
    <main>
      <section>
        <h2>Personal Finance Tracker</h2>
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            const form = e.currentTarget;
            if (await check(String(new FormData(form).get("pin")))) {
              fail(false);
              set(false);
            } else {
              form.reset();
              fail(true);
            }
          }}
        >
          <Pin />
          {error && <p className="out">Pogrešan PIN / Incorrect PIN</p>}
          <button className="primary">PIN →</button>
        </form>
      </section>
    </main>
  );
}
