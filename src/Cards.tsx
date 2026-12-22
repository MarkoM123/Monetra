import { useApp } from "./ui";
import { uid } from "./model";
import { accountBalance } from "./ledger";
import { parseMoney } from "./finance";
export function Cards() {
  const { d, save, money } = useApp();
  return (
    <section>
      <details>
        <summary>Kartice · {d.cards?.length || 0}</summary>
        <small>
          Dug je stanje kreditnog računa. Kartice istog računa dele dug. Unesite
          samo poslednje četiri cifre.
        </small>
        {d.cards?.map((c) => {
          const a = d.accounts.find((a) => a.id === c.account)!;
          return (
            <p key={c.id}>
              {c.name} · {c.bank} ••{c.last} · {a.name}{" "}
              {c.kind === "credit" && (
                <>
                  Dug {money(Math.max(0, -accountBalance(d, a)), a.currency)} ·
                  Limit {c.limit ? money(c.limit, a.currency) : "—"} · Presek{" "}
                  {c.cycle} · Dospeće {c.due}
                </>
              )}
              <button
                onClick={() =>
                  save((data) => {
                    data.cards = data.cards?.filter((x) => x.id !== c.id);
                  })
                }
              >
                Ukloni karticu
              </button>
            </p>
          );
        })}
        <form
          onSubmit={async (ev) => {
            ev.preventDefault();
            const form = ev.currentTarget,
              f = new FormData(form),
              v = (k: string) => String(f.get(k) || "");
            if (
              await save((data) => {
                const a = data.accounts.find((x) => x.id === v("account"))!;
                if (/(?:\d[ -]?){12}/.test(v("cardName") + v("bank")))
                  throw Error("Samo poslednje 4 cifre");
                (data.cards ??= []).push({
                  id: uid(),
                  name: v("cardName"),
                  bank: v("bank"),
                  last: v("last") || undefined,
                  account: a.id,
                  kind: a.type === "credit" ? "credit" : "debit",
                  limit: v("limit") ? parseMoney(v("limit")) : undefined,
                  cycle: Number(v("cycle")) || undefined,
                  due: v("due") || undefined,
                });
              })
            )
              form.reset();
          }}
        >
          <input required name="cardName" placeholder="Naziv kartice" />
          <input required name="bank" placeholder="Izdavalac" />
          <input
            name="last"
            maxLength={4}
            pattern="[0-9]{4}"
            inputMode="numeric"
            placeholder="Poslednje 4"
          />
          <select required name="account">
            <option value="">Račun (kreditni za kreditnu karticu)</option>
            {d.accounts
              .filter((a) => !a.archived)
              .map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name} · {a.type}
                </option>
              ))}
          </select>
          <input name="limit" placeholder="Kreditni limit" />
          <input
            type="number"
            min="1"
            max="31"
            name="cycle"
            placeholder="Dan preseka"
          />
          <label>
            Dospeće
            <input type="date" name="due" />
          </label>
          <button>Dodaj karticu</button>
        </form>
      </details>
    </section>
  );
}
