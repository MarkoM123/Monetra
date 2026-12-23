import { useState } from "react";
import { Amount, Currency, Sheet, categories, useApp, type Editor } from "./ui";
import {
  currencies,
  uid,
  type Tx,
  type Data,
  type Settings,
  type Fx,
  type Classification,
} from "./model";
import {
  accountBalance,
  unusedDefault,
  paymentMethod,
  snapshot,
} from "./ledger";
import { at, parseMoney, period, today, shift } from "./finance";
const get = (f: FormData, k: string) => String(f.get(k) || "");
const amount = (f: FormData, k = "amount") => parseMoney(get(f, k));
const currency = (f: FormData) => get(f, "currency") as Tx["currency"];
function useFinish() {
  const { save, open } = useApp();
  return async (fn: (d: Data) => void) => {
    if (
      await save((d) => {
        fn(d);
        return d;
      })
    )
      open(null);
  };
}
export function Entry({ tx, rule, kind }: Editor) {
  const { d, s, m, l, methods, types, money, go } = useApp(),
    finish = useFinish();
  const old = tx || rule;
  const accounts = d.accounts.filter(
    (a) => a.id === old?.account || (!a.archived && !unusedDefault(d, a)),
  );
  const initialCurrency = accounts.some((a) => a.currency === s.currency)
    ? s.currency
    : accounts[0]?.currency || s.currency;
  const [source, choose] = useState(old?.account || "");
  const selected = accounts.find((a) => a.id === source);
  const [customMethod, setMethod] = useState<number | undefined>(old?.method);
  const [type, set] = useState<Tx["type"]>(old?.type || "out"),
    [curr, setCurr] = useState(old?.currency || initialCurrency),
    [destination, setDest] = useState(old?.transfer?.to || ""),
    [repeat, toggle] = useState(kind === "rule");
  const start =
    tx?.date ||
    rule?.start ||
    (kind === "rule" ? today() : "") ||
    (m === period(today(), s.first) ? today() : at(m, s.first));
  return (
    <Sheet
      title={
        repeat ? l("Ponavljanje", "Schedule") : l("Transakcija", "Transaction")
      }
      remove={
        old
          ? () =>
              finish((d) => {
                if (tx)
                  d.transactions = d.transactions.filter((x) => x.id !== tx.id);
                if (rule) d.rules = d.rules.filter((x) => x.id !== rule.id);
              })
          : undefined
      }
      submit={(f) => {
        const date = get(f, "date");
        if (
          !selected &&
          !(type === "move" && tx?.type === "move" && !tx.transfer)
        )
          throw Error(
            l(
              "Izaberi račun za ovu transakciju.",
              "Select an account for this transaction.",
            ),
          );
        if (selected && selected.opened > date)
          throw Error(
            l(
              "Datum je pre početnog stanja računa. U profilu možeš promeniti datum početnog stanja.",
              "The date is before the account opening date. Adjust it in your profile.",
            ),
          );
        const item = {
          id: old?.id || uid(),
          type,
          amount: amount(f),
          currency: currency(f),
          category: get(f, "category") || null,
          description: get(f, "description"),
          method:
            type === "move"
              ? 3
              : (customMethod ?? (selected ? paymentMethod(selected) : 3)),
          notes: get(f, "notes"),
          tags: get(f, "tags"),
          account: selected?.id,
          transfer:
            type === "move" && destination
              ? {
                  to: destination,
                  received:
                    d.accounts.find((x) => x.id === destination)?.currency ===
                    curr
                      ? amount(f)
                      : amount(f, "received"),
                }
              : undefined,
          classification:
            type === "out" &&
            (get(f, "frequency") || get(f, "necessity") !== "unclassified")
              ? ({
                  frequency:
                    get(f, "frequency") ||
                    (repeat || tx?.auto ? "fixed" : "variable"),
                  necessity: get(f, "necessity"),
                } as Classification)
              : undefined,
        };
        const detected = tx && d.inbox?.events.find((e) => e.posted === tx.id);
        const alias = detected?.original || detected?.merchant;
        const remember =
          alias &&
          type === "out" &&
          !repeat &&
          item.category &&
          item.category !== tx?.category &&
          !d.inbox?.rules.some(
            (r) => r.alias.toLowerCase() === alias.toLowerCase(),
          ) &&
          confirm(
            l("Zapamtiti kategoriju za ", "Remember category for ") +
              alias +
              "?",
          );
        finish((d) => {
          if (remember && alias && item.category)
            d.inbox?.rules.push({
              alias,
              merchant: detected!.merchant.slice(0, 80),
              category: item.category,
            });
          if (
            type === "move" &&
            !item.transfer &&
            (!tx || tx.type !== "move" || tx.transfer)
          )
            throw Error(
              l("Izaberite odredišni račun", "Select destination account"),
            );
          if (repeat) {
            const next = get(f, "next") || date;
            if (!old && type === "out" && (next < today() || date < today()))
              throw Error(
                l(
                  "Izaberi današnji ili budući datum.",
                  "Choose today or a future date.",
                ),
              );
            if (get(f, "end") && next > get(f, "end") && next !== rule?.next)
              throw Error(
                l(
                  "Sledeći datum je posle kraja.",
                  "Next date exceeds end date.",
                ),
              );
            if (next < (rule?.last || "") || next === rule?.last)
              throw Error(
                l(
                  "Datum mora biti posle poslednje uplate.",
                  "Choose a date after the last posting.",
                ),
              );
            d.rules = d.rules.filter((x) => x.id !== rule?.id);
            d.rules.push({
              ...item,
              start: date,
              next,
              end: get(f, "end"),
              active: rule?.active ?? true,
              last: rule?.last || "",
              step: +get(f, "step"),
              unit: get(f, "unit") as "month",
            });
          } else {
            d.transactions = d.transactions.filter((x) => x.id !== tx?.id);
            d.transactions.push({
              ...item,
              date,
              auto: tx?.auto || null,
              created: tx?.created || Date.now(),
              fx: (() => {
                const fx: Fx =
                  tx?.fx && tx.date === date
                    ? structuredClone(tx.fx)
                    : snapshot(d, date);
                let changed = false;
                if (f.get("fx-override") === "on")
                  for (const c of currencies.slice(1)) {
                    const value = get(f, "fx-" + c).trim();
                    const n = value ? parseMoney(value, 6) : 0;
                    if (n !== fx.rates[c]) {
                      fx.rates[c] = n;
                      changed = true;
                    }
                  }
                return changed ? { ...fx, date, source: "manual" } : fx;
              })(),
            });
          }
        });
      }}
    >
      <div className="seg">
        {Object.entries(types).map(([key, label]) => (
          <button
            type="button"
            key={key}
            className={type === key ? "selected" : ""}
            onClick={() => set(key as Tx["type"])}
          >
            {label}
          </button>
        ))}
      </div>
      <label>
        {l("Datum", "Date")}
        <input
          required
          type="date"
          name="date"
          defaultValue={start}
          min={repeat && !old && type === "out" ? today() : undefined}
        />
        {type === "in" && !old && (
          <button
            type="button"
            onClick={(e) => {
              const input = e.currentTarget.form!.elements.namedItem(
                "date",
              ) as HTMLInputElement;
              const date = at(m, s.pay);
              input.value =
                period(date, s.first) === m ? date : at(shift(m, 1), s.pay);
            }}
          >
            {l("Dan plate", "Payday")} · {s.pay}
          </button>
        )}
      </label>
      <div className="pair cash">
        <Amount value={old?.amount} />
        <select
          name="currency"
          value={curr}
          onChange={(e) => {
            setCurr(e.target.value as Settings["currency"]);
            choose("");
            setMethod(undefined);
            setDest("");
          }}
        >
          {currencies.map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
      </div>
      {type !== "move" && (
        <label>
          {l("Kategorija", "Category")}
          <select
            required
            key={type}
            name="category"
            defaultValue={old?.category || undefined}
          >
            {categories(d, type, false, old?.category)}
          </select>
        </label>
      )}
      <label>
        {l("Opis", "Description")}
        <input
          name="description"
          defaultValue={old?.description}
          maxLength={1000}
        />
      </label>

      <label>
        {type === "in"
          ? l("Uplata na račun", "Deposit into")
          : type === "move"
            ? l("Sa računa", "From account")
            : l("Plaćanje", "Pay from")}
        <select
          name="account"
          required={
            type !== "move" || !tx || !!tx.transfer || tx.type !== "move"
          }
          value={source}
          onChange={(e) => {
            choose(e.target.value);
            setMethod(undefined);
            if (destination === e.target.value) setDest("");
          }}
        >
          <option value="">
            {l("Izaberi račun ili gotovinu", "Choose account or cash")}
          </option>
          {accounts
            .filter((a) => a.currency === curr)
            .map((a) => {
              const cards = d.cards
                ?.filter((c) => c.account === a.id && c.name !== a.name)
                .map((c) => c.name)
                .join(", ");
              return (
                <option key={a.id} value={a.id}>
                  {a.name}
                  {cards ? " (" + cards + ")" : ""} ·{" "}
                  {money(accountBalance(d, a), a.currency)}
                </option>
              );
            })}
        </select>
      </label>
      {!accounts.some((a) => a.currency === curr) && (
        <button type="button" onClick={() => go("accounts")}>
          {l("Dodaj račun za ", "Add an account for ")}
          {curr}
        </button>
      )}
      {selected && (
        <small>
          {type === "out"
            ? l("Skida se sa računa: ", "Paid from: ")
            : l("Račun: ", "Account: ")}
          {selected.name} · {money(accountBalance(d, selected), curr)}
        </small>
      )}
      {type === "move" && (
        <>
          <label>
            {l("Odredišni račun", "Destination account")}
            <select
              value={destination}
              onChange={(e) => setDest(e.target.value)}
              required={!tx || tx.type !== "move" || !!tx.transfer}
            >
              <option value="">—</option>
              {d.accounts
                .filter(
                  (a) =>
                    a.id !== source &&
                    ((!a.archived && !unusedDefault(d, a)) ||
                      a.id === old?.transfer?.to),
                )
                .map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name} ({a.currency})
                  </option>
                ))}
            </select>
          </label>
          {destination &&
            d.accounts.find((a) => a.id === destination)?.currency !== curr && (
              <label>
                {l(
                  "Primljeni iznos u valuti odredišta",
                  "Amount received in destination currency",
                )}
                <Amount name="received" value={old?.transfer?.received} />
              </label>
            )}
          {tx?.type === "move" && !tx.transfer && (
            <small>
              {l(
                "Stari prenos bez računa ostaje neutralan dok ga ne povežete.",
                "Legacy transfer remains neutral until linked.",
              )}
            </small>
          )}
        </>
      )}
      <details open={!!old?.notes || !!old?.tags}>
        <summary>{l("Dodatne opcije", "More options")}</summary>
        {selected && type !== "move" && selected.type !== "cash" && (
          <label>
            {l("Način plaćanja za izveštaj", "Payment method for reports")}
            <select
              name="method"
              value={customMethod ?? paymentMethod(selected)}
              onChange={(e) => setMethod(Number(e.target.value))}
            >
              {methods.map((v, i) =>
                i !== 0 || customMethod === 0 ? (
                  <option key={i} value={i}>
                    {v}
                  </option>
                ) : null,
              )}
            </select>
          </label>
        )}
        {type === "out" && (
          <details>
            <summary>
              {l("Podela za analizu", "Expense classification")}
            </summary>
            <label>
              {l("Tip troška", "Cost type")}
              <select
                name="frequency"
                defaultValue={old?.classification?.frequency || ""}
              >
                <option value="">{l("Automatski", "Automatic")}</option>
                <option value="fixed">{l("Fiksni", "Fixed")}</option>
                <option value="variable">{l("Promenljivi", "Variable")}</option>
              </select>
            </label>
            <label>
              {l("Da li je trošak neophodan?", "Is this essential?")}
              <select
                name="necessity"
                defaultValue={old?.classification?.necessity || "unclassified"}
              >
                <option value="unclassified">
                  {l("Bez oznake", "Unclassified")}
                </option>
                <option value="essential">{l("Neophodni", "Essential")}</option>
                <option value="discretionary">
                  {l("Po izboru", "Discretionary")}
                </option>
              </select>
            </label>
          </details>
        )}
        {!repeat && (curr !== s.currency || tx?.fx?.source === "manual") && (
          <details>
            <summary>
              {l("Ručno podesi kurs", "Historical rates / manual override")}
            </summary>
            <label className="check">
              <input name="fx-override" type="checkbox" />
              {l("Primeni ručne kurseve", "Apply manual rates")}
            </label>
            <small>
              {l(
                "Jedinica valute za 1 EUR. Ako promenite datum, bez ručnog unosa koristi se kurs za novi datum.",
                "Units per EUR. If date changes, the new date rate is used unless overridden.",
              )}
            </small>
            {currencies.map((c) => (
              <label key={c}>
                {c}
                <input
                  name={"fx-" + c}
                  readOnly={c === "EUR"}
                  defaultValue={
                    (tx?.fx || snapshot(d, start)).rates[c] / 1e6 || ""
                  }
                  inputMode="decimal"
                />
              </label>
            ))}
          </details>
        )}

        <input
          name="notes"
          placeholder={l("Beleška", "Note")}
          defaultValue={old?.notes}
        />
        <input name="tags" placeholder="#tag" defaultValue={old?.tags} />
      </details>
      {!old && (
        <label className="check">
          <input
            type="checkbox"
            checked={repeat}
            onChange={(e) => {
              const input = e.currentTarget.form!.elements.namedItem(
                "date",
              ) as HTMLInputElement;
              if (e.target.checked && type === "out" && input.value < today())
                input.value = today();
              toggle(e.target.checked);
            }}
          />
          {l("Ponavljaj", "Repeat")}
        </label>
      )}
      {repeat && (
        <>
          <div className="pair">
            <label>
              {l("Svakih", "Every")}
              <input
                type="number"
                required
                min="1"
                max="365"
                defaultValue={rule?.step || 1}
                name="step"
              />
            </label>
            <label>
              {l("Period", "Period")}
              <select name="unit" defaultValue={rule?.unit || "month"}>
                {["day", "week", "month", "year"].map((v, i) => (
                  <option value={v} key={v}>
                    {l(["dana", "nedelja", "meseci", "godina"][i], v + "(s)")}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <label>
            {l("Kraj (opciono)", "End (optional)")}
            <input
              name="end"
              min={!old && type === "out" ? today() : undefined}
              type="date"
              defaultValue={rule?.end}
            />
          </label>
          {rule && (
            <label>
              {l("Sledeći datum", "Next date")}
              <input name="next" type="date" defaultValue={rule.next} />
            </label>
          )}
          <small>
            {l(
              "Prva stavka se knjiži na izabrani datum, zatim u zadatom razmaku.",
              "The first payment posts on the selected date, then repeats at this interval.",
            )}
          </small>
        </>
      )}
      {tx?.auto && (
        <small>
          {l("Menjate samo ovu stavku.", "Editing this occurrence only.")}
        </small>
      )}
    </Sheet>
  );
}
export function OtherEditor(e: Editor) {
  const { l, d, m, money } = useApp(),
    finish = useFinish();
  const { cat: a, budget: b, goal: g } = e;
  if (e.kind === "cat") {
    const used =
      a &&
      (d.cats.some((x) => x.parent === a.id) ||
        [...d.transactions, ...d.budgets, ...d.rules].some(
          (x) => x.category === a.id,
        ));
    return (
      <Sheet
        title={l("Kategorija", "Category")}
        remove={
          a && !used
            ? () =>
                finish((d) => (d.cats = d.cats.filter((x) => x.id !== a.id)))
            : undefined
        }
        submit={(f) =>
          finish((d) => {
            d.cats = d.cats.filter((x) => x.id !== a?.id);
            d.cats.push({
              id: a?.id || uid(),
              name: get(f, "name"),
              color: get(f, "color"),
              icon: get(f, "icon"),
              order: a?.order ?? Math.max(0, ...d.cats.map((a) => a.order)) + 1,
              parent: a?.parent || e.parent || null,
              type: a?.type || e.dir || "out",
              archived: f.has("archive"),
            });
          })
        }
      >
        <label>
          {l("Naziv", "Name")}
          <input required name="name" maxLength={80} defaultValue={a?.name} />
        </label>
        <div className="pair">
          <label>
            {l("Ikona", "Icon")}
            <input
              required
              name="icon"
              maxLength={12}
              defaultValue={a?.icon || "◆"}
            />
          </label>
          <label>
            {l("Boja", "Color")}
            <input
              type="color"
              name="color"
              defaultValue={a?.color || "#9793ff"}
            />
          </label>
        </div>
        <label className="check">
          <input type="checkbox" name="archive" defaultChecked={a?.archived} />
          {l("Arhiviraj", "Archive")}
        </label>
        {used && (
          <p>
            {l(
              "Kategorija je u upotrebi. Arhiviranje čuva istoriju i aktivna ponavljanja.",
              "In use. Archiving preserves history and active rules.",
            )}
          </p>
        )}
      </Sheet>
    );
  }
  if (e.kind === "budget")
    return (
      <Sheet
        title={l("Mesečni limit", "Monthly limit")}
        remove={
          b
            ? () =>
                finish(
                  (d) => (d.budgets = d.budgets.filter((x) => x.id !== b.id)),
                )
            : undefined
        }
        submit={(f) =>
          finish((d) => {
            const category = get(f, "category") || null;
            if (
              d.budgets.some(
                (x) =>
                  x.month === m && x.category === category && x.id !== b?.id,
              )
            )
              throw Error(l("Limit već postoji", "Limit already exists"));
            d.budgets = d.budgets.filter((x) => x.id !== b?.id);
            d.budgets.push({
              id: b?.id || uid(),
              category,
              month: m,
              currency: currency(f),
              amount: amount(f),
            });
          })
        }
      >
        <select name="category" defaultValue={b?.category || ""}>
          <option value="">{l("Ukupni budžet", "Overall budget")}</option>
          {categories(d, "out", false, b?.category)}
        </select>
        <div className="pair">
          <Amount value={b?.amount} />
          <Currency value={b?.currency} />
        </div>
      </Sheet>
    );
  if (e.kind === "fund" && g)
    return (
      <Sheet
        title={g.name}
        submit={(f) =>
          finish((d) => {
            const a = d.goals.find((x) => x.id === g.id)!;
            a.current += amount(f) * Number(get(f, "sign"));
            if (a.current < 0)
              throw Error(l("Nedovoljno sredstava", "Insufficient funds"));
          })
        }
      >
        <p>{money(g.current, g.currency)}</p>
        <select name="sign">
          <option value="1">{l("Dodaj", "Add")}</option>
          <option value="-1">{l("Povuci", "Withdraw")}</option>
        </select>
        <Amount />
      </Sheet>
    );
  return (
    <Sheet
      title={l("Cilj štednje", "Savings goal")}
      remove={
        g
          ? () =>
              finish((d) => (d.goals = d.goals.filter((x) => x.id !== g.id)))
          : undefined
      }
      submit={(f) =>
        finish((d) => {
          d.goals = d.goals.filter((x) => x.id !== g?.id);
          d.goals.push({
            id: g?.id || uid(),
            opened: g?.opened || today(),
            name: get(f, "name"),
            icon: get(f, "icon"),
            target: amount(f),
            current:
              Number(get(f, "current").replace(",", ".")) === 0
                ? 0
                : amount(f, "current"),
            description: get(f, "description"),
            deadline: get(f, "deadline"),
            currency: currency(f),
          });
        })
      }
    >
      <label>
        {l("Naziv", "Name")}
        <input name="name" required defaultValue={g?.name} />
      </label>
      <label>
        {l("Ikona", "Icon")}
        <input name="icon" defaultValue={g?.icon || "◎"} />
      </label>
      <label>
        {l("Ciljni iznos", "Target")}
        <div className="pair">
          <Amount value={g?.target} />
          <Currency value={g?.currency} />
        </div>
      </label>
      <label>
        {l("Već izdvojeno", "Allocated")}
        <Amount name="current" required={false} value={g?.current} />
      </label>
      <label>
        {l("Rok", "Deadline")}
        <input
          required
          type="date"
          name="deadline"
          defaultValue={g?.deadline}
        />
      </label>
      <label>
        {l("Opis", "Description")}
        <input name="description" defaultValue={g?.description} />
      </label>
    </Sheet>
  );
}
