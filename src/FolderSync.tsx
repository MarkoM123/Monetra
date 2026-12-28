import { useEffect, useState, useRef } from "react";
import { uid, familyPacket } from "./model";
import { decryptBackup } from "./security";
import { seal, unseal } from "./vault";
import { useApp } from "./ui";
import { today, period } from "./finance";
import { prefixFor, replicate } from "./replica";

const key = "family-folder-v1";
let state = "",
  running = false;
const listeners = new Map<string, (result: string | null) => void>();
function notify(status: string) {
  state = status;
  window.dispatchEvent(new Event("family-status"));
}
function request(
  pick: boolean,
  prefix = "",
  suffix = "",
  data: string | null = null,
) {
  return new Promise<string>((resolve, reject) => {
    const id = pick ? "choose" : uid();
    if (listeners.has(id)) return reject();
    window.familyReply = (nonce, result) => listeners.get(nonce)?.(result);
    const timeout = setTimeout(
      () => listeners.get(id)?.(null),
      pick ? 180000 : 45000,
    );
    listeners.set(id, (result) => {
      clearTimeout(timeout);
      listeners.delete(id);
      if (!result) reject();
      else resolve(result);
    });
    if (pick) window.FamilyFolder!.choose();
    else window.FamilyFolder!.exchange(id, prefix, suffix, data);
  });
}
export function disconnect() {
  localStorage.removeItem(key);
  window.FamilyFolder?.stop();
  notify("");
}
export function FolderSettings() {
  const { s, m, l } = useApp();
  const [status, set] = useState(state),
    [waiting, wait] = useState(false);
  useEffect(() => {
    const refresh = () => set(state);
    window.addEventListener("family-status", refresh);
    return () => window.removeEventListener("family-status", refresh);
  }, []);
  return (
    <section>
      <h3>{l("Automatska razmena", "Automatic exchange")}</h3>
      <p>
        {l(
          "Nakon prve ručne razmene izaberi isti sinhronizovani folder na svim telefonima. Dok je Monetra otvorena i otključana, svake dve minute proverava izveštaje za tekući period. Šalje tvoj nadimak, mesečne zbirove i troškove koje posebno izabereš. Pružalac usluge vidi datume i šifrovane fajlove. Lozinka je zaštićena na uređaju. Isključivanje ne briše deljene fajlove.",
          "After the first manual exchange select the same synced folder on all phones. While open and unlocked Monetra checks the current period every two minutes, sharing your display name, totals and individually selected expenses. The provider sees dates and encrypted files. The password is protected on the device. Disconnecting keeps shared files.",
        )}
      </p>
      {localStorage.getItem(key) ? (
        <>
          <button onClick={() => window.dispatchEvent(new Event("family-now"))}>
            {l("Sinhronizuj period", "Sync period")} · {m}
          </button>
          <button onClick={disconnect}>
            {l("Isključi razmenu", "Disconnect")}
          </button>
        </>
      ) : (
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            const form = e.currentTarget,
              f = new FormData(form),
              file = f.get("proof"),
              pass = String(f.get("pass"));
            wait(true);
            try {
              if (
                !(file instanceof File) ||
                file.size > 500000 ||
                pass.length < 12
              )
                throw Error();
              const proof = familyPacket.parse(
                JSON.parse(await decryptBackup(await file.text(), pass)),
              );
              if (proof.group !== s.family!.group) throw Error();
              const token = seal(
                "household",
                JSON.stringify({
                  group: proof.group,
                  self: s.family!.self,
                  pass,
                }),
              );
              form.reset();
              await request(true);
              localStorage.setItem(key, token);
              notify("ready");
              window.dispatchEvent(new Event("family-now"));
            } catch {
              notify("error");
            } finally {
              wait(false);
            }
          }}
        >
          <label>
            {l(
              "Potvrdi domaćinstvo izvezenim porodičnim JSON fajlom",
              "Verify household with exported family JSON",
            )}
            <input
              type="file"
              required
              name="proof"
              accept=".json,application/json"
            />
          </label>
          <input
            name="pass"
            type="password"
            minLength={12}
            required
            autoComplete="off"
            placeholder={l("Porodična lozinka", "Family passphrase")}
          />
          <button disabled={waiting}>
            {l(
              "Dozvoli razmenu i izaberi folder",
              "Enable exchange and select folder",
            )}
          </button>
        </form>
      )}
      <small role="status">
        {status === "error"
          ? l(
              "Proveri pristup folderu, izveštaj, valutu i lozinku.",
              "Check folder access, report, currency and password.",
            )
          : status === "ready"
            ? l("Povezano", "Connected")
            : status
              ? l("Poslednja provera · ", "Last check · ") + status
              : ""}
      </small>
    </section>
  );
}
export function FolderMonitor() {
  const ctx = useApp(),
    latest = useRef(ctx);
  const anchor = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    latest.current = ctx;
  });
  useEffect(() => {
    if (!window.FamilyFolder) return;
    let active = true;
    async function run(event?: Event) {
      const token = localStorage.getItem(key);
      const { d, s, save } = latest.current;
      const valid = () =>
        active &&
        !document.hidden &&
        !!anchor.current &&
        !anchor.current.closest("[hidden],[inert]") &&
        token === localStorage.getItem(key) &&
        latest.current.d === d;
      if (!s.family || !token || running || !valid()) return;
      running = true;
      try {
        const auth = JSON.parse(unseal("household", token));
        if (auth.self !== s.family.self || auth.group !== s.family.group)
          throw Error();
        const m = event?.type === "family-now" ? latest.current.m : period(today(), s.first),
          prefix = prefixFor(auth.group, m);
        const files = JSON.parse(await request(false, prefix));
        if (!valid()) return;
        const r = await replicate(d, m, auth.pass, files);
        if (!valid()) return;
        if (
          r.changed &&
          !(await save(
            (data) => {
              data.settings.family = r.family;
            },
            () => notify("error"),
          ))
        )
          return;
        if (
          !active ||
          document.hidden ||
          anchor.current?.closest("[hidden],[inert]") ||
          token !== localStorage.getItem(key)
        )
          return;
        if (r.body) await request(false, prefix, r.suffix, r.body);
        notify(m + " · " + new Date().toLocaleTimeString(s.lang === "sr" ? "sr-Latn-RS" : "en", {
          hour: "2-digit", minute: "2-digit",
        }));
      } catch {
        notify("error");
      } finally {
        running = false;
      }
    }
    const timer = setInterval(run, 120000),
      initial = setTimeout(run, 2500);
    window.addEventListener("family-now", run);
    return () => {
      active = false;
      clearInterval(timer);
      clearTimeout(initial);
      window.removeEventListener("family-now", run);
    };
  }, []);
  return <span ref={anchor} />;
}
