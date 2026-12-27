import { SharedExpenses } from "./SharedExpenses";
import { FolderSettings, disconnect } from "./FolderSync";
import { useState } from "react";
import { exchange } from "./family";
import { familyPacket } from "./model";
import { encryptBackup, decryptBackup } from "./security";
import { download } from "./export";
import { useApp } from "./ui";
import { sum } from "./finance";

export function FamilySync() {
  const { d, s, l, m, save, money } = useApp();
  const [status, tell] = useState(""),
    [busy, setBusy] = useState(false);
  const report = s.family?.reports.find((x) => x.month === m);
  return (
    <details>
      <summary>
        {l("Razmena između telefona", "Exchange across phones")} · {m}
      </summary>
      <p>
        {l(
          "Ručna sinhronizacija. Svako na svom telefonu bira svoje ime. Prvi član izvozi fajl u deljenu fasciklu, ostali prvo uvoze pa izvoze ažurirani fajl. Koristite istu posebnu lozinku, valutu i početak meseca.",
          "Manual sync. Choose your own name on each phone. One person exports to a shared folder. Others import before exporting an updated file. Use the same dedicated passphrase, currency and month start.",
        )}
      </p>
      <p>
        {l(
          "Delite imena, mesečne zbirove i posebno označene troškove svih učesnika. Svaki račun dodelite samo jednom članu na jednom telefonu. Zajedničke stavke bez člana se preskaču. Svako sa lozinkom može menjati izveštaj.",
          "Shares participant names, monthly totals and individually selected expenses. Assign each account to one person on one phone. Unassigned entries are skipped. Anyone with the password can edit a report.",
        )}
      </p>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          if (busy) return;
          const form = e.currentTarget,
            f = new FormData(form),
            pwd = String(f.get("password") || ""),
            self = String(f.get("self") || s.family?.self || "");
          const reading =
            (e.nativeEvent as SubmitEvent).submitter?.getAttribute("value") ===
            "read";
          const file = f.get("packet");
          setBusy(true);
          tell("");
          try {
            if (pwd.length < 12) throw Error();
            let input;
            if (reading) {
              if (!(file instanceof File) || !file.size || file.size > 500000)
                throw Error();
              input = familyPacket.parse(
                JSON.parse(await decryptBackup(await file.text(), pwd)),
              );
              if (
                !confirm(
                  l("Uvezi zbirne iznose za ", "Import totals for ") +
                    input.month +
                    " · " +
                    input.people.map((p) => p.name).join(", ") +
                    l(" · deljeni troškovi ", " · shared expenses ") +
                    input.people.reduce((n, p) => n + (p.items?.length || 0), 0) +
                    "?",
                )
              )
                return;
            }
            const copy = structuredClone(d);
            const next = exchange(copy, m, self, input);
            const encrypted = reading
              ? ""
              : await encryptBackup(JSON.stringify(next), pwd);
            if (
              await save((data) => {
                data.settings.family = copy.settings.family;
              })
            ) {
              if (!reading) download(encrypted, "json");
              form.reset();
              tell(
                reading
                  ? l(
                      "Pregled ažuriran. Izvezi za ostale članove.",
                      "Updated. Export to share changes.",
                    )
                  : l(
                      "Izveštaj pripremljen. Sačuvaj fajl.",
                      "Report ready. Save the file.",
                    ),
              );
            }
          } catch {
            tell(
              l(
                "Proveri lozinku, fajl, domaćinstvo, različita imena, mesec, valutu i kurseve.",
                "Check password, file, household, distinct names, period, currency and rates.",
              ),
            );
          } finally {
            setBusy(false);
          }
        }}
      >
        <label>
          {l("Na ovom telefonu sam", "On this phone I am")}
          <select
            required
            name="self"
            disabled={!!s.family}
            key={s.family?.self}
            defaultValue={s.family?.self || ""}
          >
            <option value="">—</option>
            {s.members?.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </label>
        <input
          type="password"
          name="password"
          required
          minLength={12}
          autoComplete="off"
          placeholder={l(
            "Porodična lozinka · 12+ znakova",
            "Family password · 12+ characters",
          )}
        />
        <input type="file" name="packet" accept=".json,application/json" />
        <button disabled={busy} value="read">
          {l("Uvezi izveštaj", "Import report")}
        </button>
        <button disabled={busy} value="write">
          {l("Izvezi izveštaj", "Export report")}
        </button>
        <p role="status">{status}</p>
      </form>
      {s.family && <SharedExpenses />}
      {s.family && window.FamilyFolder && <FolderSettings />}
      {report && (
        <>
          <h3>
            {l(
              "Poslednja razmena · prihodi / rashodi",
              "Last exchange · income / expenses",
            )}
          </h3>
          {report.people.map((p) => (
            <p key={p.id}>
              {p.name} · {money(p.income, report.currency)} /{" "}
              {money(p.expense, report.currency)}
            </p>
          ))}
          <strong>
            {l("Ukupno", "Total")} ·{" "}
            {money(sum(report.people.map((p) => p.income)), report.currency)} /{" "}
            {money(sum(report.people.map((p) => p.expense)), report.currency)}
          </strong>
        </>
      )}
      {s.family && (
        <button
          onClick={() => {
            if (
              confirm(
                l(
                  "Ukloni lokalne porodične izveštaje? Lične transakcije ostaju.",
                  "Remove local household reports? Personal entries are kept.",
                ),
              )
            )
              void save((data) => {
                disconnect();
                delete data.settings.family;
              });
          }}
        >
          {l("Napusti domaćinstvo", "Leave household")}
        </button>
      )}
    </details>
  );
}
