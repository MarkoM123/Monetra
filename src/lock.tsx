import { vault, seal, unseal } from "./vault";
import {
  useCallback,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  Fingerprint,
  LockKeyhole,
  ScanFace,
  Smartphone,
  ArrowRight,
} from "lucide-react";
import { uid } from "./model";
import { useApp } from "./ui";
const key = "finance:screen:" + location.pathname;
const bio = key + ":bio",
  timeout = key + ":delay";
const hasPin = () => localStorage.getItem(key) !== null;
const hasBio = () => localStorage.getItem(bio) !== null;
const locked = () => hasPin() || hasBio();
// Honor an existing 15-minute timeout from 10016 until the owner changes it.
const delays = [0, 30, 60, 300];
function seconds() {
  const n = Number(localStorage.getItem(timeout));
  return delays.includes(n) || n === 900 ? n : 0;
}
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
async function check(pin: string, migrate = true) {
  const now = Date.now(),
    delay = Number(localStorage.getItem(key + ":until"));
  if (!hasPin() || delay > now || !/^[0-9]{6,12}$/.test(pin)) return false;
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
  if (migrate && vault() && !raw.startsWith("sealed:"))
    localStorage.setItem(key, "sealed:" + seal("screen", record));
  localStorage.removeItem(key + ":n");
  localStorage.removeItem(key + ":until");
  return true;
}
function available() {
  try {
    return (
      !!window.MonetraNative?.authenticate &&
      window.MonetraNative.available?.() === true
    );
  } catch {
    return false;
  }
}
function promptUser(enroll = false, credential = false) {
  return new Promise<boolean>((resolve) => {
    const native = window.MonetraNative;
    if (!native?.authenticate || window.monetraAuth) return resolve(false);
    const nonce = Array.from(crypto.getRandomValues(new Uint8Array(16)), (x) =>
      x.toString(16).padStart(2, "0"),
    ).join("");
    const cancel = () => {
      window.monetraAuth?.(nonce, false);
      try {
        native.cancelAuthentication?.(nonce);
      } catch {
        /* Android may already have closed the prompt. */
      }
    };
    cancelPrompt = cancel;
    const timer = setTimeout(cancel, 60000);
    window.monetraAuth = (n, ok) => {
      if (n === nonce) {
        clearTimeout(timer);
        cancelPrompt = undefined;
        delete window.monetraAuth;
        resolve(ok === true && !document.hidden);
      }
    };
    try {
      native.authenticate(
        nonce,
        enroll,
        credential,
        localStorage.getItem("ui-lang") || "sr",
      );
    } catch {
      cancel();
    }
  });
}
async function writePin(
  pin: string,
  expected: string | null,
  valid: () => boolean,
) {
  const start = lockSequence;
  const salt = uid();
  const record = salt + ":" + (await digest(pin, salt));
  if (
    start !== lockSequence ||
    document.hidden ||
    document.querySelector("[data-ledger][inert]") ||
    !valid() ||
    localStorage.getItem(key) !== expected
  )
    throw Error("Screen changed");
  localStorage.setItem(
    key,
    vault() ? "sealed:" + seal("screen", record) : record,
  );
}
export function LockSettings() {
  const { l } = useApp();
  const [enabled, set] = useState(hasPin);
  const [active, toggle] = useState(hasBio);
  const [changing, change] = useState(false);
  const [message, tell] = useState("");
  const [busy, wait] = useState(false);
  const [delay, select] = useState(seconds);
  const form = useRef<HTMLFormElement>(null);
  const pending = useRef(false);
  const native = window.MonetraNative;
  const supported = available();
  const [offerDevice, setOfferDevice] = useState(false);
  const [useDevice, chooseDevice] = useState(false);
  const mode = enabled
    ? active
      ? l("PIN + biometrija", "PIN + biometrics")
      : l("Samo PIN", "PIN only")
    : active
      ? l("Samo biometrija", "Biometrics only")
      : l("Bez zaštite", "Off");
  async function apply(
    action: "pin" | "disable" | "bio" | "delay",
    nextDelay = delay,
  ) {
    const el = form.current;
    if (!el || pending.current || document.hidden || el.closest("[inert]"))
      return;
    const data = new FormData(el),
      pin = String(data.get("pin") || "");
    const start = lockSequence,
      prior = localStorage.getItem(key);
    const valid = () =>
      start === lockSequence &&
      !document.hidden &&
      el.isConnected &&
      !el.closest("[inert]") &&
      prior === localStorage.getItem(key) &&
      enabled === hasPin() &&
      active === hasBio();
    if (!valid()) return;
    pending.current = true;
    wait(true);
    tell("");
    try {
      const next = changing ? String(data.get("nextPin") || "") : pin;
      if (
        action === "pin" &&
        (!/^[0-9]{6,12}$/.test(next) || next !== data.get("again"))
      )
        return tell(
          l(
            "Ponovi isti PIN od 6 do 12 cifara.",
            "Repeat the same 6–12 digit PIN.",
          ),
        );
      // A shorter timeout cannot weaken the current protection.
      if (action !== "delay" || nextDelay > seconds()) {
        if (enabled) {
          if (!(await check(pin, false)))
            return tell(
              l(
                "Pogrešan PIN ili sačekaj pre novog pokušaja.",
                "Incorrect PIN or try again later.",
              ),
            );
        } else if (
          active &&
          !(await promptUser(false, useDevice || !available()))
        ) {
          setOfferDevice(true);
          return tell(
            l(
              "Promena nije potvrđena. Pokušaj ponovo ili koristi zaključavanje uređaja.",
              "Change not verified. Retry or use your device lock.",
            ),
          );
        }
      }
      if (!valid()) return;
      if (action === "bio" && !active) {
        if (!supported || !(await promptUser(true)))
          return tell(
            l("Biometrija nije potvrđena.", "Biometrics not verified."),
          );
        if (!valid()) return;
      }
      if (action === "delay") {
        if (!delays.includes(nextDelay)) return;
        localStorage.setItem(timeout, String(nextDelay));
        select(nextDelay);
      } else {
        if (!enabled && !active) {
          localStorage.setItem(timeout, "30");
          select(30);
        }
        if (action === "pin") {
          await writePin(next, prior, valid);
          tell(
            changing
              ? l("PIN je promenjen", "PIN changed")
              : l("PIN je uključen.", "PIN enabled."),
          );
        } else if (action === "disable" && enabled) {
          localStorage.removeItem(key);
        } else if (action === "bio") {
          if (active) localStorage.removeItem(bio);
          else localStorage.setItem(bio, "1");
        }
        if (!locked()) localStorage.removeItem(timeout);
        set(hasPin());
        toggle(hasBio());
        change(false);
      }
      setOfferDevice(false);
      chooseDevice(false);
      el.reset();
    } catch {
      tell(
        l(
          "Promena nije sačuvana. Pokušaj ponovo.",
          "Change not saved. Try again.",
        ),
      );
    } finally {
      pending.current = false;
      wait(false);
    }
  }
  return (
    <section
      id="notice-protection"
      tabIndex={-1}
      data-mode={enabled ? (active ? "both" : "pin") : active ? "bio" : "off"}
    >
      <h2>{l("Zaštita aplikacije", "App protection")}</h2>
      <strong>{mode}</strong>
      {enabled && active && (
        <small>
          {l(
            "Možeš da se otključaš biometrijom ili Monetra PIN-om. Za promene unesi trenutni PIN.",
            "Unlock with biometrics or your Monetra PIN. Enter the current PIN to make changes.",
          )}
        </small>
      )}
      {active && !enabled && (
        <small>
          {l(
            "Android pri otvaranju proverava lice ili otisak. Ako provera ne uspe, koristi zaključavanje uređaja.",
            "Android checks your face or fingerprint on entry. If verification fails, use your device lock.",
          )}
        </small>
      )}
      {enabled && !active && (
        <small>
          {l(
            "Zapamti PIN. Bez njega se lokalni podaci ne mogu otključati.",
            "Keep your PIN safe. Without it you cannot unlock local data.",
          )}
        </small>
      )}
      <form
        ref={form}
        onSubmit={(e) => {
          e.preventDefault();
          if (!enabled || changing) void apply("pin");
        }}
      >
        {active && !enabled && offerDevice && supported && (
          <label>
            <input
              type="checkbox"
              checked={useDevice}
              disabled={busy}
              onChange={(e) => chooseDevice(e.target.checked)}
            />
            {l(
              "Potvrdi promenu zaključavanjem uređaja",
              "Verify change with device lock",
            )}
          </label>
        )}
        {enabled && (
          <label>
            {l("Trenutni PIN za promene", "Current PIN for changes")}
            <Pin />
          </label>
        )}
        {!changing && (active || supported) && (
          <button
            type="button"
            value="bio"
            disabled={busy}
            onClick={() => void apply("bio")}
          >
            <Fingerprint />
            {active
              ? l("Isključi biometriju", "Disable biometrics")
              : l("Uključi biometriju", "Enable biometrics")}
          </button>
        )}
        {!active && native?.available && !supported && (
          <small>
            {l(
              "Za biometriju je potreban Android 11 ili noviji i registrovano lice ili otisak koje Android prihvata kao jaku biometriju.",
              "Biometrics require Android 11 or later and a face or fingerprint enrolled as strong by Android.",
            )}
          </small>
        )}
        {(!enabled || changing) && (
          <>
            <label>
              {changing
                ? l("Novi PIN", "New PIN")
                : l("Monetra PIN (opciono)", "Monetra PIN (optional)")}
              <Pin name={changing ? "nextPin" : "pin"} />
            </label>
            <label>
              {l("Ponovi PIN", "Repeat PIN")}
              <Pin repeat />
            </label>
            <button disabled={busy || !crypto.subtle} type="submit">
              {changing
                ? l("Sačuvaj novi PIN", "Save new PIN")
                : l("Uključi PIN", "Enable PIN")}
            </button>
          </>
        )}
        {enabled && (
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              form.current?.reset();
              tell("");
              change(!changing);
            }}
          >
            {changing ? l("Otkaži", "Cancel") : l("Promeni PIN", "Change PIN")}
          </button>
        )}
        {enabled && !changing && (
          <button
            type="button"
            onClick={() => void apply("disable")}
            disabled={busy}
          >
            {l("Isključi PIN", "Disable PIN")}
          </button>
        )}
      </form>
      {(enabled || active) && !changing && (
        <label>
          {l("Zaključaj po odlasku u pozadinu", "Lock in background")}
          <select
            value={delay}
            disabled={busy}
            onChange={(e) => void apply("delay", Number(e.target.value))}
          >
            {delay === 900 && (
              <option value="900" disabled>
                15 min
              </option>
            )}
            {delays.map((n) => (
              <option key={n} value={n}>
                {!n
                  ? l("Odmah", "Immediately")
                  : n === 30
                    ? "30 s"
                    : n / 60 + " min"}
              </option>
            ))}
          </select>
        </label>
      )}
      {message && <p role="status">{message}</p>}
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
  const l = (sr: string, en: string) =>
    localStorage.getItem("ui-lang") === "en" ? en : sr;
  const enrolled = hasBio();
  const enter = useCallback(() => {
    armed.current = false;
    atGate.current = false;
    setAttempts(0);
    setEver(true);
    set(false);
    fail(false);
    notify("");
  }, []);
  const verify = useCallback(
    async (device: boolean, automatic = false) => {
      const native = window.MonetraNative;
      if (
        !atGate.current ||
        !locked() ||
        document.hidden ||
        busy.current ||
        !hasBio() ||
        !native?.authenticate ||
        (automatic && !armed.current)
      )
        return;
      try {
        // A WebView may finish loading before the Activity has window focus.
        if (native.canPrompt && !native.canPrompt()) return;
        armed.current = false;
        if (!device && !available()) {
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
        if (start !== lockSequence || document.hidden || !atGate.current)
          return;
        if (verified && hasBio()) enter();
        else notify("cancel");
      } finally {
        busy.current = false;
        setChecking(false);
        setRequest("");
      }
    },
    [enter],
  );
  useLayoutEffect(() => {
    let timer = 0;
    let away = 0,
      awayTick = 0;
    const reset = () => {
      if (away || document.hidden) return;
      clearTimeout(timer);
      timer = window.setTimeout(visibilityLock, 300000);
    };
    reset();
    const inputs = ["keydown", "pointerdown", "scroll"];
    inputs.forEach((k) => window.addEventListener(k, reset));
    function background() {
      if (away) return;
      // A real background transition invalidates pending settings changes,
      // including first enrollment while no lock is active yet.
      ++lockSequence;
      cancelPrompt?.();
      if (!locked()) return;
      away = Date.now();
      awayTick = performance.now();
      if (atGate.current) armed.current = true;
      clearTimeout(timer);
      const delay = seconds() * 1000;
      if (!delay && !atGate.current) visibilityLock();
      else if (!atGate.current)
        timer = window.setTimeout(visibilityLock, delay);
    }
    function ready() {
      if (!away && !document.hidden) void verify(false, true);
    }
    function resume() {
      if (document.hidden) return;
      if (
        !atGate.current &&
        away &&
        (Date.now() < away ||
          Math.max(Date.now() - away, performance.now() - awayTick) >=
            seconds() * 1000)
      )
        visibilityLock();
      else if (
        !atGate.current &&
        !document.querySelector("[data-ledger][inert]")
      )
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
      clearTimeout(timer);
      ++lockSequence;
      cancelPrompt?.();
      window.MonetraNative?.protect?.();
      if (locked()) {
        atGate.current = true;
        armed.current = true;
        fail(false);
        notify("");
        document
          .querySelectorAll<HTMLInputElement>('input[type="password"]')
          .forEach((el) => {
            el.value = "";
          });
        document
          .querySelector("dialog[open]")
          ?.dispatchEvent(new Event("cancel"));
        set(true);
      }
    }
    document.addEventListener("visibilitychange", visibility);
    ready();
    return () => {
      cancelPrompt?.();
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
        <main
          className="lockScreen"
          lang={l("sr-Latn", "en")}
          data-theme={localStorage.getItem("ui-theme") || "system"}
        >
          <div className="lockPanel">
            <div className="lockBrand">
              <img width="40" height="40" alt="" src="./192.png" />
              Monetra
            </div>
            <div
              className="lockSymbol"
              data-waiting={request === "bio"}
              aria-hidden="true"
            >
              {enrolled ? (
                <ScanFace size={46} strokeWidth={1.5} />
              ) : (
                <LockKeyhole size={38} strokeWidth={1.6} />
              )}
            </div>
            <h1>{l("Dobro došli", "Welcome back")}</h1>
            <p role="status" aria-live="polite">
              {request === "bio"
                ? l(
                    "Potvrdi lice ili otisak prsta.",
                    "Verify your face or fingerprint.",
                  )
                : request === "device"
                  ? l(
                      "Potvrdi zaključavanje uređaja.",
                      "Confirm your device credentials.",
                    )
                  : notice === "missing" && !hasPin()
                    ? l(
                        "Biometrija nije dostupna. Potvrdi zaključavanje uređaja.",
                        "Biometrics unavailable. Verify your device lock.",
                      )
                    : notice === "cancel" && !hasPin()
                      ? l(
                          "Pokušaj ponovo ili potvrdi zaključavanje uređaja.",
                          "Try again or verify your device lock.",
                        )
                      : notice === "missing"
                        ? l(
                            "Biometrija nije dostupna. Unesi Monetra PIN.",
                            "Biometrics unavailable. Enter your Monetra PIN.",
                          )
                        : notice === "cancel"
                          ? l(
                              "Pokušaj ponovo ili unesi Monetra PIN.",
                              "Try again or enter your Monetra PIN.",
                            )
                          : enrolled
                            ? l(
                                "Otključaj svoje finansije.",
                                "Unlock your finances.",
                              )
                            : l(
                                "Za nastavak unesi Monetra PIN.",
                                "Enter your Monetra PIN to continue.",
                              )}
            </p>
            {request !== "bio" && request !== "device" && (
              <>
                {enrolled && (
                  <button
                    type="button"
                    className="unlockBio"
                    aria-label={l("Otključaj", "Unlock")}
                    disabled={checking}
                    onClick={() => void verify(false)}
                  >
                    <Fingerprint size={23} />
                    {l("Otključaj", "Unlock")}
                  </button>
                )}
                {hasPin() && (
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
                              Math.min(
                                30000,
                                1000 * 2 ** Math.min(attempts - 2, 5),
                              ),
                            ),
                          );
                        if (start !== lockSequence || document.hidden) return;
                        const verified = await check(
                          String(new FormData(form).get("pin")),
                        );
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
                    {error && (
                      <p className="out" role="alert">
                        {localStorage.getItem("ui-lang") === "en"
                          ? "Incorrect PIN or try again later."
                          : "Pogrešan PIN ili sačekaj pre novog pokušaja."}
                      </p>
                    )}
                    <button disabled={checking} className="primary">
                      {l("Nastavi PIN-om", "Continue with PIN")}{" "}
                      <ArrowRight size={18} />
                    </button>
                  </form>
                )}
                {enrolled && (
                  <button
                    type="button"
                    className="unlockDevice"
                    disabled={checking}
                    onClick={() => void verify(true)}
                  >
                    <Smartphone size={17} />
                    {l("Zaključavanje uređaja", "Device lock")}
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
