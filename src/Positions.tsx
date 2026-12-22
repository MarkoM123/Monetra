import { freeze, measure } from "./positions";
import { today } from "./finance";
import { useApp } from "./ui";
export function Positions() {
  const { d, save, money } = useApp(),
    history = [...(d.positions || [])].sort((a, b) =>
      b.date.localeCompare(a.date),
    );
  function current() {
    try {
      const m = measure(d, today());
      return (
        <p>
          Imovina {money(m.assets)} · Obaveze {money(m.debt)} · Neto{" "}
          {money(m.assets - m.debt)}
        </p>
      );
    } catch {
      return <p>Nepotpuni kursevi ili procene</p>;
    }
  }
  return (
    <section>
      <h2>Stanje imovine</h2>
      {current()}
      <small>
        Uključeni su i arhivirani računi sa stanjem. Kredite i dugove vodite kao
        negativan saldo. Snimak je trajan.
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
          Proverio sam sva stanja računa prema izvodima
        </label>
        <button>Sačuvaj snimak</button>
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
              Imovina {money(p.assets, p.currency)} · Dug{" "}
              {money(p.debt, p.currency)} · FX {p.fx.source}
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
