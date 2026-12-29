import { useEffect, useState } from "react";
import { uid } from "./model";
import { parseMoney, today } from "./finance";
import { Amount, Currency, useApp } from "./ui";
import {
  type Book,
  type Member,
  type Role,
  type Shared,
  type Unit,
  copyEntry,
  enroll,
  invitationProof,
  queue,
  secret,
  self,
  sharedId,
  view,
} from "./householdClient";
import {
  disconnect,
  listen,
  manage,
  saveShared,
  snapshot,
  startAgent,
  sync,
} from "./householdStore";

export function HouseholdAgent() {
  useEffect(startAgent, []);
  return null;
}

function Enrollment() {
  const { l, s } = useApp();
  const [create, setCreate] = useState(false);
  return (
    <>
      <p>
        {l(
          "Koristi samo pouzdani server domaćinstva. Server vidi IP adresu, uloge, identifikatore uređaja, vreme i veličinu šifrovanih izmena. Članovi vide samo zajedničku evidenciju. Privatni računi ostaju na uređaju.",
          "Use a trusted household server. It sees your IP, roles, device IDs, timing and encrypted message sizes. Members see the shared book only. Private accounts stay on this device.",
        )}
      </p>
      <form
        autoComplete="off"
        onSubmit={async (e) => {
          e.preventDefault();
          const form = e.currentTarget,
            data = new FormData(form);
          const host = String(data.get("host")).trim();
          const code = String(data.get("code")).trim();
          if (
            await saveShared(
              () => enroll(host, create ? "create" : "join", code),
              s.lang,
            )
          )
            form.reset();
        }}
      >
        <label>
          {l("Povezivanje", "Connection")}
          <select
            value={create ? "create" : "join"}
            onChange={(e) => setCreate(e.target.value === "create")}
          >
            <option value="join">
              {l("Prihvati poziv", "Accept invitation")}
            </option>
            <option value="create">
              {l("Napravi domaćinstvo", "Create household")}
            </option>
          </select>
        </label>
        <label>
          {l("Javna HTTPS adresa servera", "Public HTTPS server origin")}
          <input
            type="url"
            name="host"
            placeholder="https://…"
            required
            autoCapitalize="none"
          />
        </label>
        <label>
          {create
            ? l("Kod administratora servera", "Server registration code")
            : l("Jednokratni poziv", "One-time invitation")}
          <input
            key={String(create)}
            type="password"
            autoComplete="new-password"
            name="code"
            required
          />
        </label>
        <label>
          <input type="checkbox" required />
          {l(
            "Dozvoljavam automatsku razmenu zajedničkih stavki dok je aplikacija otvorena i otključana.",
            "Allow automatic sync of shared records while the app is open and unlocked.",
          )}
        </label>
        <button>{l("Poveži uređaj", "Connect device")}</button>
      </form>
    </>
  );
}

function Membership({ book, busy }: { book: Book; busy: boolean }) {
  const { l } = useApp();
  const [code, setCode] = useState("");
  const me = self(book),
    owner = me?.role === "owner";
  const roleName = (role: Role) =>
    role === "owner"
      ? l("Vlasnik", "Owner")
      : role === "editor"
        ? l("Uređivanje", "Editor")
        : l("Pregled", "Viewer");
  useEffect(() => {
    const clear = () => setCode("");
    const timeout = setTimeout(clear, 900000);
    window.addEventListener("monetra-lock", clear);
    return () => {
      clearTimeout(timeout);
      window.removeEventListener("monetra-lock", clear);
    };
  }, [code]);
  async function invite(role: Role, target?: Member) {
    if (
      !confirm(
        l(
          "Omogući pristup celoj zajedničkoj evidenciji? ",
          "Allow access to the full shared history? ",
        ) +
          roleName(role) +
          " · " +
          (target?.member.slice(0, 8) || l("Novi član", "New member")),
      )
    )
      return;
    const token = secret() + book.key;
    const proof = await invitationProof(book.origin, token);
    if (
      await manage(book, "invite", {
        proof,
        role,
        target: target?.member || null,
      })
    )
      setCode(token);
  }
  return (
    <details>
      <summary>{l("Članovi i uređaji", "Members and devices")}</summary>
      {owner && (
        <>
          <p>
            {l(
              "Za oporavak poveži još jedan svoj uređaj pre gubitka ovog telefona. Opoziv sprečava budući pristup serveru. Već preuzete kopije ostaju kod članova.",
              "Pair a second owner device before losing this phone. Revocation blocks future server access. Members retain downloaded copies.",
            )}
          </p>
          <button disabled={busy} onClick={() => invite("editor")}>
            {l("Pozovi člana da uređuje", "Invite editor")}
          </button>
          <button disabled={busy} onClick={() => invite("viewer")}>
            {l("Pozovi člana za pregled", "Invite viewer")}
          </button>
          {code && (
            <label>
              {l(
                "Poziv važi 15 minuta i sadrži ključ. Pošalji ga privatno samo osobi kojoj veruješ, uz adresu servera.",
                "Valid for 15 minutes. This invitation contains the key. Send privately to the trusted recipient with the server origin.",
              )}
              <textarea
                readOnly
                value={code}
                rows={6}
                onFocus={(e) => e.target.select()}
              />
            </label>
          )}
          <button
            disabled={busy}
            onClick={async () => {
              if (await manage(book, "cancel")) setCode("");
            }}
          >
            {l(
              "Otkaži sve neiskorišćene pozive",
              "Cancel all unused invitations",
            )}
          </button>
        </>
      )}
      {book.members.map((x, i) => (
        <div key={x.device}>
          <p>
            {roleName(x.role)} · {x.member.slice(0, 8)} ·{" "}
            {l("Uređaj", "Device")} {x.device.slice(0, 8)}
            {x.device === book.device && l(" (ovaj telefon)", " (this phone)")}
          </p>
          {owner && (
            <>
              {book.members.findIndex((m) => m.member === x.member) === i && (
                <>
                  <button disabled={busy} onClick={() => invite(x.role, x)}>
                    {l("Dodaj uređaj članu", "Pair device for member")}
                  </button>
                  {x.member !== me?.member && (
                    <button
                      disabled={busy}
                      onClick={() => {
                        if (
                          confirm(
                            l(
                              "Ukloniti člana i sve njegove uređaje?",
                              "Remove member and all their devices?",
                            ),
                          )
                        )
                          void manage(book, "remove", { target: x.member });
                      }}
                    >
                      {l("Ukloni člana", "Remove member")}
                    </button>
                  )}
                </>
              )}
              {x.device !== book.device && (
                <button
                  disabled={busy}
                  onClick={() => {
                    if (
                      confirm(
                        l("Opozvati pristup uređaju?", "Revoke device access?"),
                      )
                    )
                      void manage(book, "revoke", { target: x.device });
                  }}
                >
                  {l("Opozovi uređaj", "Revoke device")}
                </button>
              )}
            </>
          )}
        </div>
      ))}
    </details>
  );
}

function Records({ book }: { book: Book }) {
  const { d, l, m, money, date, types } = useApp();
  const [month, setMonth] = useState(m);
  const editable = self(book)?.role !== "viewer";
  const records = view(book);
  const entries = Object.entries(records);
  const accounts = entries.filter(([, x]) => x.kind === "account");
  const [selected, select] = useState("");
  const id = accounts.find(([k]) => k === selected)?.[0] || accounts[0]?.[0];
  const active = records[id];
  const currency = active?.kind === "account" ? active.currency : null;
  const rows = entries.filter(
    ([, x]) =>
      x.kind !== "account" &&
      x.account === id &&
      x.date.startsWith(month + "-"),
  );
  const total = (kind: string) =>
    rows.reduce(
      (sum, [, row]) =>
        row.kind === kind && row.kind !== "account"
          ? sum + BigInt(row.amount)
          : sum,
      0n,
    );
  function amount(n: bigint) {
    return Number.isSafeInteger(Number(n)) && currency
      ? money(Number(n), currency)
      : l("Prevelik zbir", "Total too large");
  }
  function describe(x: Shared) {
    if (x.kind === "account") return x.label + " · " + x.currency;
    const acc = records[x.account];
    return acc?.kind === "account"
      ? [
          acc.label,
          date(x.date),
          x.kind === "budget" ? l("Budžet", "Budget") : types[x.kind],
          money(x.amount, acc.currency),
        ].join(" · ")
      : "—";
  }
  const available = d.transactions.filter(
    (t) =>
      t.type !== "move" &&
      t.currency === currency &&
      t.date.startsWith(month + "-"),
  );
  return (
    <>
      {book.drafts.map((x) => {
        if (!x.conflict) return null;
        const id = x.write.id;
        return (
          <div key={id} role="alert">
            <p>
              {l(
                "Istovremena izmena. Tvoj predlog",
                "Concurrent edit. Your draft",
              )}{" "}
              · {describe(x.value)}
            </p>
            <p>
              {l("Na serveru", "On server")} ·{" "}
              {describe(book.records[id].value)}
            </p>
            <button
              onClick={() =>
                saveShared(async () => ({
                  ...book,
                  drafts: book.drafts.filter((d) => d !== x),
                }))
              }
            >
              {l("Zadrži verziju sa servera", "Keep server version")}
            </button>
            <button
              onClick={() => saveShared(() => queue(book, id, x.value, true))}
            >
              {l("Primeni moj predlog", "Apply my draft")}
            </button>
          </div>
        );
      })}
      {editable && (
        <details>
          <summary>{l("Dodaj zajednički račun", "Add shared account")}</summary>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const form = e.currentTarget,
                data = new FormData(form),
                key = uid();
              if (
                await saveShared(() =>
                  queue(book, key, {
                    kind: "account",
                    label: String(data.get("label")).trim(),
                    currency: String(data.get("currency")) as Unit,
                  }),
                )
              ) {
                form.reset();
                select(key);
              }
            }}
          >
            <label>
              {l(
                "Naziv bez privatnih podataka",
                "Label without private information",
              )}
              <input required maxLength={40} name="label" />
            </label>
            <label>
              {l("Valuta", "Currency")}
              <Currency />
            </label>
            <button>{l("Podeli novi račun", "Share new account")}</button>
          </form>
        </details>
      )}
      {!currency ? (
        <p>{l("Još nema zajedničkih računa.", "No shared accounts yet.")}</p>
      ) : (
        <>
          <label>
            {l("Zajednički račun", "Shared account")}
            <select value={id} onChange={(e) => select(e.target.value)}>
              {accounts.map(([key, x]) => (
                <option value={key} key={key}>
                  {describe(x)}
                </option>
              ))}
            </select>
          </label>
          <label>
            {l("Kalendarski mesec", "Calendar month")}
            <input
              type="month"
              value={month}
              required
              onChange={(e) => {
                if (/^\d{4}-\d{2}$/.test(e.target.value))
                  setMonth(e.target.value);
              }}
            />
          </label>
          <p>
            {l("Prihodi", "Income")} · {amount(total("in"))}
          </p>
          <p>
            {l("Rashodi", "Expenses")} · {amount(total("out"))}
          </p>
          <p>
            {l("Razlika", "Net")} · {amount(total("in") - total("out"))}
          </p>
          {total("budget") > 0n && (
            <p>
              {l("Preostali budžet", "Budget remaining")} ·{" "}
              {amount(total("budget") - total("out"))}
            </p>
          )}
          {editable && (
            <div key={id + month}>
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  const form = e.currentTarget,
                    data = new FormData(form);
                  if (
                    await saveShared(async () => {
                      const kind = String(data.get("kind")) as
                        "out" | "in" | "budget";
                      const budget = kind === "budget";
                      const key = budget
                        ? await sharedId(book, "budget", id + month)
                        : uid();
                      const day = budget
                        ? month + "-01"
                        : String(data.get("day"));
                      if (!day.startsWith(month + "-")) throw Error();
                      return queue(book, key, {
                        kind,
                        amount: parseMoney(String(data.get("amount"))),
                        account: id,
                        date: day,
                      });
                    })
                  )
                    form.reset();
                }}
              >
                <label>
                  {l("Zajednička stavka", "Shared record")}
                  <select name="kind">
                    <option value="out">{types.out}</option>
                    <option value="in">{types.in}</option>
                    <option value="budget">
                      {l("Postavi mesečni budžet", "Set monthly budget")}
                    </option>
                  </select>
                </label>
                <label>
                  {l("Iznos", "Amount")} · {currency}
                  <Amount />
                </label>
                <label>
                  {l("Datum prometa", "Transaction date")}
                  <input
                    name="day"
                    type="date"
                    required
                    defaultValue={
                      today().startsWith(month) ? today() : month + "-01"
                    }
                  />
                </label>
                <button>{l("Podeli stavku", "Share record")}</button>
              </form>
              {!!available.length && (
                <details>
                  <summary>
                    {l(
                      "Podeli izabranu privatnu stavku",
                      "Share selected private entry",
                    )}
                  </summary>
                  <p>
                    {l(
                      "Kopiraju se samo datum, smer i iznos. Opis i privatni račun ostaju ovde.",
                      "Copy date, direction and amount only. Description and private account stay here.",
                    )}
                  </p>
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      const tx = available.find(
                        (t) =>
                          t.id === new FormData(e.currentTarget).get("copy"),
                      );
                      if (!tx) return;
                      const record = copyEntry(tx, id, currency);
                      if (
                        confirm(
                          l(
                            "Podeliti sa svim članovima?",
                            "Share with all members?",
                          ) +
                            " " +
                            describe(record),
                        )
                      ) {
                        void saveShared(async () => {
                          const key = await sharedId(book, "copy", tx.id);
                          if (records[key]) throw Error();
                          return queue(book, key, record);
                        });
                      }
                    }}
                  >
                    <label>
                      {l("Privatna stavka", "Private entry")}
                      <select name="copy" required defaultValue="">
                        <option value="">—</option>
                        {available.map((t) => (
                          <option key={t.id} value={t.id}>
                            {date(t.date)} · {types[t.type]} ·{" "}
                            {money(t.amount, t.currency)} · {t.description}
                          </option>
                        ))}
                      </select>
                    </label>
                    <button>{l("Pregledaj kopiju", "Preview copy")}</button>
                  </form>
                </details>
              )}
            </div>
          )}
          {rows.map(
            ([key, item]) =>
              item.kind !== "account" && (
                <div key={key}>
                  <p>{describe(item)}</p>
                  {editable && !book.drafts.some((d) => d.write.id === key) && (
                    <details>
                      <summary>{l("Ispravi iznos", "Correct amount")}</summary>
                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          const raw = String(
                            new FormData(e.currentTarget).get("amount"),
                          );
                          void saveShared(async () =>
                            queue(book, key, {
                              ...item,
                              amount: parseMoney(raw),
                            }),
                          );
                        }}
                      >
                        <label>
                          {l("Novi iznos", "New amount")} · {currency}
                          <Amount />
                        </label>
                        <button>
                          {l("Podeli ispravku", "Share correction")}
                        </button>
                      </form>
                    </details>
                  )}
                </div>
              ),
          )}
        </>
      )}
    </>
  );
}

function ConnectedHousehold() {
  const { l } = useApp();
  const [{ book, busy, status }, refresh] = useState(snapshot);
  useEffect(() => listen(() => refresh(snapshot())), []);
  const messages: Record<string, string> = {
    storage: l(
      "Promena nije sačuvana. Proveri prostor i zaštitu uređaja pa ponovi.",
      "Change was not saved. Check device security and storage, then retry.",
    ),
    offline: l(
      "Nema veze. Sačuvane izmene ostaju na uređaju do ponovnog pokušaja.",
      "Offline. Saved changes stay on this device until retry.",
    ),
    denied: l(
      "Pristup je odbijen. Proveri poziv ili opoziv uređaja.",
      "Access denied. Check invitation or device revocation.",
    ),
    service: l(
      "Provera servera ili šifrovanih podataka nije uspela.",
      "Could not verify service or encrypted data.",
    ),
    invalid: l(
      "Proveri unos ili da li je stavka već podeljena.",
      "Check your input or whether the entry was already shared.",
    ),
  };
  return (
    <details style={{ overflowWrap: "anywhere" }}>
      <summary>
        {l("Domaćinstvo na više uređaja", "Household across devices")}
      </summary>
      {status && <p role="alert">{messages[status]}</p>}
      {!book ? (
        status !== "storage" && <Enrollment />
      ) : (
        <>
          <p>{book.origin}</p>
          <p role="status">
            {busy
              ? l("Provera…", "Checking…")
              : book.checked
                ? l("Poslednja provera", "Last check") +
                  " · " +
                  new Date(book.checked).toLocaleString(l("sr-Latn-RS", "en"))
                : l("Čeka se povezivanje", "Connection pending")}
          </p>
          <p>
            {l("Nepotvrđene izmene", "Unconfirmed changes")} ·{" "}
            {book.drafts.length}
          </p>
          <button disabled={busy} onClick={() => void sync()}>
            {l("Sinhronizuj sada", "Sync now")}
          </button>
          {book.device && (
            <>
              <Membership book={book} busy={busy} />
              <Records book={book} />
            </>
          )}
          <button
            onClick={() => {
              if (
                confirm(
                  l(
                    "Obrisati lokalnu zajedničku evidenciju, ključ i neslate izmene? Za povratak je potreban novi poziv sa drugog uređaja vlasnika. Server i privatna evidencija ostaju nepromenjeni.",
                    "Erase the local shared book, key and unsent edits? Returning requires a new invitation from another owner device. Server and private ledger stay unchanged.",
                  ),
                )
              )
                disconnect(book);
            }}
          >
            {l(
              "Prekini vezu i ukloni lokalnu kopiju",
              "Disconnect and remove local copy",
            )}
          </button>
        </>
      )}
    </details>
  );
}

export function HouseholdRemote() {
  return window.HouseholdBridge ? <ConnectedHousehold /> : null;
}
