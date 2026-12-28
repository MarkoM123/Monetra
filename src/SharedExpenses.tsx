import { useState } from "react";
import { useApp } from "./ui";
import { purposes } from "./model";
import { rows, today, convert } from "./finance";
import { owner } from "./planning";
import { selectExpense, sharedExpenses } from "./family";

export function SharedExpenses() {
  const { d, s, m, save, money, date, l } = useApp();
  const [editing, edit] = useState(false),
    [limit, more] = useState(12),
    [error, fail] = useState(""),
    [busy, wait] = useState(false);
  const family = s.family!;
  const report = family.reports.find((r) => r.month === m);
  const mine = sharedExpenses(d, m);
  const title = {
    food: l("Hrana", "Food"),
    home: l("Dom", "Home"),
    bills: l("Računi", "Bills"),
    travel: l("Prevoz", "Transport"),
    kids: l("Deca", "Children"),
    other: l("Ostalo", "Other"),
  };
  const eligible = editing ? rows(d, m)
    .filter((t) => t.date <= today() && t.type === "out" && owner(d, t) === family.self)
    .sort((a, b) => b.date.localeCompare(a.date) || b.created - a.created) : [];
  const compatible = report && report.first === s.first && report.currency === s.currency;
  const list = (compatible ? report.people : []).flatMap((p) =>
    (p.id === family.self ? [] : p.items || []).map((item) => ({ ...item, name: p.name, by: p.id })),
  );
  for (const item of mine) list.push({ ...item, name: l("Ja", "Me"), by: family.self });
  list.sort((a, b) => b.date.localeCompare(a.date));
  const picks = family.picks?.filter((p) => p.month === m) || [];
  async function update(id: string, value: string) {
    wait(true);
    fail("");
    const purpose = purposes.find((p) => p === value);
    try {
      await save((draft) => selectExpense(draft, m, id, purpose),
        () => fail(l("Proveri valutu, vlasnika i ograničenje od 32 stavke.", "Check currency, owner and the 32-item limit.")));
    } finally {
      wait(false);
    }
  }
  const total = list.reduce((n, item) => n + item.amount, 0);
  return (
    <section className="sharedExpenses">
      <h3>{l("Deljeni troškovi", "Shared expenses")} · {m}</h3>
      <small>
        {l(
          "Uključeni su u ukupne rashode. Tvoje izmene vide se ovde odmah, a na ostalim telefonima posle razmene. Svako uređuje svoje stavke.",
          "Already included in expenses. Your changes appear here immediately and on other phones after exchange. Each person edits their own items.",
        )}
      </small>
      {list.length > 0 && (
        <>
          <strong>{l("Zajedno", "Combined")} · {Number.isSafeInteger(total) ? money(total) : "—"}</strong>
          {list.slice(0, limit).map((item) => (
            <p key={item.by + item.id}>
              {date(item.date)} · {item.name} · {title[item.purpose]} · {money(item.amount)}
            </p>
          ))}
          {list.length > limit && <button onClick={() => more(limit + 12)}>{l("Još", "More")}</button>}
        </>
      )}
      <button type="button" onClick={() => edit(!editing)}>
        {editing ? l("Zatvori izbor", "Close selection") : l("Izaberi svoje troškove", "Choose your expenses")}
      </button>
      {editing && (
        <>
          <p>
            {l(
              "Izborom namene deliš datum, namenu i iznos u osnovnoj valuti, uključujući buduće izmene u ovom periodu. Naziv trgovca, račun i beleške ostaju privatni. Ažurirajte sve telefone pre deljenja. Ranije kopije ostaju kod primalaca.",
              "Choosing a purpose shares date, purpose and base-currency amount, including later edits in this period. Merchant, account and notes stay private. Update all phones before sharing. Recipients keep earlier copies.",
            )}
          </p>
          <small>{l("Izabrano", "Selected")} · {picks.length} / 32</small>
          {!eligible.length && <p>{l("Nema troškova dodeljenih tebi.", "No expenses assigned to you.")}</p>}
          {eligible.slice(0, limit).map((t) => {
            const pick = picks.find((p) => p.tx === t.id);
            return (
              <label key={t.id}>
                {date(t.date)} · {t.description || l("Trošak", "Expense")} · {money(convert(s, t))}
                <select name="shareExpense" disabled={busy} value={pick?.purpose || ""}
                  onChange={(e) => void update(t.id, e.target.value)}>
                  <option value="">{l("Privatno", "Private")}</option>
                  {purposes.map((p) => <option value={p} key={p}>{title[p]}</option>)}
                </select>
              </label>
            );
          })}
          {picks.filter((p) => !eligible.some((t) => t.id === p.tx)).map((p) => (
            <button key={p.id} disabled={busy} onClick={() => void update(p.tx, "")}>
              {l("Ukloni zastareli izbor", "Remove unavailable selection")} · {title[p.purpose]}
            </button>
          ))}
          {eligible.length > limit && <button onClick={() => more(limit + 12)}>{l("Prikaži još", "Load more")}</button>}
          {error && <p role="alert">{error}</p>}
        </>
      )}
    </section>
  );
}
