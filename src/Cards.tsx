import { useApp, typeName } from "./ui";
import { uid } from "./model";
import { accountBalance } from "./ledger";
import { parseMoney } from "./finance";
export function Cards({ setup = false }: { setup?: boolean } = {}) {
  const { d, save, money, l } = useApp();
  return (
    <section>
      <details open={!setup}>
        <summary>
          {setup
            ? l("Dodaj ili pregledaj kartice", "Add or view cards")
            : l("Kartice", "Cards")}{" "}
          · {d.cards?.length || 0}
        </summary>
        <small>
          {l(
            "Kartice dele stanje računa. Unesi samo poslednje četiri cifre.",
            "Cards share the account balance. Enter only the last four digits.",
          )}
        </small>
        {d.cards?.map((c) => {
          const a = d.accounts.find((a) => a.id === c.account)!;
          return (
            <p key={c.id} id={"notice-" + c.id} tabIndex={-1}>
              {c.name} · {c.bank} ••{c.last} · {a.name}{" "}
              {c.kind === "credit" && (
                <>
                  {l("Dug", "Debt")} {money(Math.max(0, -accountBalance(d, a)), a.currency)} ·
                  Limit {c.limit ? money(c.limit, a.currency) : "—"} · {l("Presek", "Statement day")}{" "}
                  {c.cycle} · {l("Dospeće", "Due")} {c.due}
                </>
              )}
              <button
                disabled={
                  d.transactions.some((t) => t.cardId === c.id) ||
                  d.rules.some((t) => t.cardId === c.id)
                }
                onClick={() =>
                  save((data) => {
                    data.cards = data.cards?.filter((x) => x.id !== c.id);
                  })
                }
              >
                {l("Ukloni karticu", "Remove card")}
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
                  network: v("network"),
                  kind:
                    a.type === "credit"
                      ? "credit"
                      : f.has("virtual")
                        ? "virtual"
                        : "debit",
                  limit: v("limit") ? parseMoney(v("limit")) : undefined,
                  cycle: Number(v("cycle")) || undefined,
                  due: v("due") || undefined,
                });
              })
            )
              form.reset();
          }}
        >
          <input
            required
            name="cardName"
            placeholder={l("Naziv kartice", "Card name")}
          />
          <select name="network" aria-label={l("Kartična mreža", "Network")}>
            {["Visa", "Mastercard", "Dina", "Other"].map((n) => (
              <option value={n} key={n}>{n === "Other" ? l("Ostalo", "Other") : n}</option>
            ))}
          </select>
          <label className="check">
            <input type="checkbox" name="virtual" />
            {l("Virtuelna debitna", "Virtual debit")}
          </label>
          <input required name="bank" placeholder={l("Izdavalac", "Issuer")} />
          <input
            name="last"
            maxLength={4}
            pattern="[0-9]{4}"
            inputMode="numeric"
            placeholder={l("Poslednje 4", "Last four")}
          />
          <select required name="account">
            <option value="">
              {l(
                "Račun (kreditni za kreditnu karticu)",
                "Account (use credit for credit cards)",
              )}
            </option>
            {d.accounts
              .filter((a) => !a.archived && a.type !== "cash")
              .map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name} · {typeName(a.type, l)}
                </option>
              ))}
          </select>
          <input
            name="limit"
            placeholder={l("Kreditni limit", "Credit limit")}
          />
          <input
            type="number"
            min="1"
            max="31"
            name="cycle"
            placeholder={l("Dan preseka", "Statement day")}
          />
          <label>
            {l("Dospeće", "Due date")}
            <input type="date" name="due" />
          </label>
          <button>{l("Dodaj karticu", "Add card")}</button>
        </form>
      </details>
    </section>
  );
}
