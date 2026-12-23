import { freeze, measure } from "./positions";
import { today } from "./finance";
import { useApp } from "./ui";
export function Positions() {
  const { l, d, save, money } = useApp(),
    history = [...(d.positions || [])].sort((a, b) =>
      b.date.localeCompare(a.date),
    );
  function current() {
    try {
      const m = measure(d, today());
      return (
        <p>
          {l("Imovina", "Assets")} {money(m.assets)} ·{" "}
          {l("Obaveze", "Liabilities")} {money(m.debt)} · {l("Neto", "Net")}{" "}
          {money(m.assets - m.debt)}
        </p>
      );
    } catch {
      return (
        <p>
          {l("Nepotpuni kursevi ili procene", "Incomplete rates or valuations")}
        </p>
      );
    }
  }
  return (
    <section>
      <h2>{l("Stanje imovine", "Net worth")}</h2>
      {current()}
      <small>
        {l(
          "Uključeni su i arhivirani računi sa stanjem. Kredite i dugove vodite kao negativan saldo. Snimak je trajan.",
          "Archived accounts with balances are included. Record loans and debts as negative balances. Snapshots are permanent.",
        )}
      </small>
      <form
        onSubmit={(ev) => {
          ev.preventDefault();
          const f = new FormData(ev.currentTarget);
          void save((data) =>
            freeze(data, String(f.get("date")), f.has("confirmed")),
          );
        }}
      >
        <input
          type="date"
          name="date"
          max={today()}
          defaultValue={today()}
          required
        />
        <label>
          <input name="confirmed" type="checkbox" />
          {l(
            "Proverio sam sva stanja računa prema izvodima",
            "I checked all account balances against statements",
          )}
        </label>
        <button>{l("Sačuvaj snimak", "Save snapshot")}</button>
      </form>
      {history.map((p, i) => {
        const prior = history[i + 1],
          net = p.assets - p.debt;
        return (
          <details key={p.date}>
            <summary>
              {p.date} · {money(net, p.currency)}{" "}
              {prior?.currency === p.currency &&
                " · Δ " + money(net - prior.assets + prior.debt, p.currency)}
            </summary>
            <p>
              {l("Imovina", "Assets")} {money(p.assets, p.currency)} ·{" "}
              {l("Dug", "Debt")} {money(p.debt, p.currency)} · FX {p.fx.source}
            </p>
            {p.lines.map((x, i) => (
              <p key={i}>
                {x.name} · {money(x.amount, x.currency)} →{" "}
                {money(x.base, p.currency)} · {x.source}
              </p>
            ))}
          </details>
        );
      })}
    </section>
  );
}
