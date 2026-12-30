import { merchantKey } from "./serbian";
import { MemberField } from "./Household";
import { incomeAmount, canDivide, divide, frequent } from "./entry";
import { source } from "./overview";
import { useState, useMemo, useRef } from "react";
import { Amount, Currency, Sheet, categories, useApp, type Editor, shortTime, sourceName } from "./ui";
import {
  currencies,
  uid,
  type Tx,
  type Data,
  type Settings,
  type Fx,
  type Classification,
} from "./model";
import { snapshot } from "./ledger";
import { at, parseMoney, period, today, shift } from "./finance";
const get = (f: FormData, k: string) => String(f.get(k) || "");
const amount = (f: FormData, k = "amount") => parseMoney(get(f, k));
const currency = (f: FormData) => get(f, "currency") as Tx["currency"];
function useFinish(manual = false) {
  const { save, open } = useApp();
  return async (fn: (d: Data) => void) => {
    if (
      await save(
        (d) => {
          fn(d);
          return d;
        },
        undefined,
        manual,
      )
    )
      open(null);
  };
}
export function Entry({
  tx,
  rule: existing,
  suggestion,
  kind,
  initial,
  account,
  observed,
}: Editor) {
  const { d, s, m, l, methods, types, go, open, money } = useApp(),
    finish = useFinish(kind === "tx" && !observed);
  const savingIncome = useRef(false);
  const rule = existing || suggestion;
  const old = tx || rule;
  const [type, set] = useState<Tx["type"]>(old?.type || initial || "out"),
    [curr, setCurr] = useState(
      old?.currency ||
        d.accounts.find((a) => a.id === account)?.currency ||
        s.currency,
    ),
    [destination, setDest] = useState(old?.transfer?.to || ""),
    [repeat, toggle] = useState(kind === "rule");
  const top = useMemo(
    () => (!old && type !== "move" ? frequent(d, type) : []),
    [d, old, type],
  );
  const [selected, pick] = useState(old?.account || account || "");
  const [cardId, pickCard] = useState(old?.cardId || "");
  const eligible = d.accounts.filter(
    (a) => !a.archived || a.id === old?.account,
  );
  const available = eligible.filter((a) => a.currency === curr);
  const paidFrom = selected || (available.length === 1 ? available[0].id : "");
  const linked = tx && d.inbox?.events.find((e) => e.posted === tx.id);
  const cash = eligible.find((a) => a.id === paidFrom)?.type === "cash";
  const [split, setSplit] = useState(false);
  const [pickedDate, setPickedDate] = useState("");
  const opening = eligible.filter(a=> a.id === paidFrom || (type==="move" && a.id===destination))
    .map(a=>a.opened).sort().at(-1);
  if (!old && !d.accounts.some((a) => !a.archived))
    return (
      <Sheet
        title={l("Prvi račun", "First account")}
        submitLabel={l("Dodaj račun", "Add account")}
        submit={() => {
          open(null);
          go("newAccount");
        }}
      >
        <p>
          {l(
            "Prvo dodaj račun ili gotovinu da bi se znalo odakle novac dolazi ili odlazi.",
            "Add an account or cash first to track where money comes from or goes.",
          )}
        </p>
      </Sheet>
    );
  const start =
    tx?.date ||
    observed?.date ||
    rule?.start ||
    (m === period(today(), s.first) ? today() : at(m, s.first));
  return (
    <Sheet
      title={
        repeat ? l("Ponavljanje", "Schedule") : l("Transakcija", "Transaction")
      }
      remove={
        old && !suggestion
          ? () =>
              finish((d) => {
                if (tx)
                  d.transactions = d.transactions.filter((x) => x.id !== tx.id);
                if (rule) d.rules = d.rules.filter((x) => x.id !== rule.id);
              })
          : undefined
      }
      submit={(f) => {
        if (savingIncome.current) return;
        const income = type === "in" && kind === "tx" && !repeat && !observed && !linked;
        const date = get(f, "date");
        if (opening && date < opening)
          throw Error(l("Datum je pre početnog stanja računa. Najraniji datum je ", "Date precedes the opening balance. Earliest date is ") + opening);
        const item = {
          id: suggestion ? uid() : old?.id || uid(),
          type,
          amount: income ? incomeAmount(get(f, "amount"), s) : amount(f),
          currency: currency(f),
          category: get(f, "category") || null,
          description: get(f, "description"),
          method: get(f, "card")
            ? d.cards?.find((c) => c.id === get(f, "card"))?.kind === "credit"
              ? 2
              : 1
            : +get(f, "method"),
          notes: get(f, "notes"),
          tags: get(f, "tags"),
          member: get(f, "member") || undefined,
          account:
            get(f, "account") ||
            d.cards?.find((c) => c.id === get(f, "card"))?.account ||
            undefined,
          cardId: get(f, "card") || undefined,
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
            type === "out" && get(f, "frequency")
              ? ({
                  frequency: get(f, "frequency"),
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
            (r) => merchantKey(r.alias) === merchantKey(alias),
          ) &&
          confirm(
            l("Zapamtiti kategoriju za ", "Remember category for ") +
              alias +
              "?",
          );
        savingIncome.current = income;
        void finish((d) => {
          if (remember && alias && item.category)
            d.inbox?.rules.push({
              alias,
              merchant: detected!.merchant.slice(0, 80),
              category: item.category,
            });
          if (type === "move" && !item.transfer && (!tx || tx.transfer))
            throw Error(
              l("Izaberite odredišni račun", "Select destination account"),
            );
          if (repeat) {
            const next = get(f, "next") || date;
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
            d.rules = d.rules.filter((x) => x.id !== existing?.id);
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
            if (!old && type === "move" && get(f, "fee").trim()) {
              const category = get(f, "feeCategory");
              if (!category)
                throw Error(
                  l("Izaberi kategoriju provizije", "Choose fee category"),
                );
              d.transactions.push({
                ...item,
                id: uid(),
                type: "out",
                transfer: undefined,
                description: l("Provizija za prenos", "Transfer fee"),
                category,
                amount: amount(f, "fee"),
                date,
                created: Date.now(),
                auto: null,
                fx: snapshot(d, date),
              });
            }
            const saved: Tx = {
              ...item,
              date,
              auto: tx?.auto || null,
              created: tx?.created || observed?.time || Date.now(),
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
                      fx.nbsQuotes = fx.nbsQuotes?.filter(k => k !== c);
                      fx.rates[c] = n;
                      changed = true;
                    }
                  }
                return changed ? { ...fx, date, source: "manual" } : fx;
              })(),
            };
            d.transactions.push(saved);
            if (get(f, "partCategory"))
              divide(d, saved, get(f, "partCategory"), amount(f, "partAmount"));
          }
        }).finally(() => { savingIncome.current = false; });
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
      <div className="pair cash">
        <Amount focus={!old} value={old?.amount} />
        <select
          name="currency"
          value={curr}
          onChange={(e) => {
            setCurr(e.target.value as Settings["currency"]);
            pick("");
            pickCard("");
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
          {!categories(d,type,false,old?.category).length && <small role="alert">
            {l("U Profilu dodaj ili vrati kategoriju za ovu vrstu transakcije.", "Add or restore a category for this transaction type in Profile.")}
          </small>}
        </label>
      )}
      {top.length > 0 && (
        <div className="actions">
          {top.map((c) => (
            <button
              type="button"
              key={c.id}
              onClick={(e) => {
                (
                  e.currentTarget.form!.elements.namedItem(
                    "category",
                  ) as HTMLSelectElement
                ).value = c.id;
              }}
            >
              {c.name}
            </button>
          ))}
        </div>
      )}
      <label>
        {type === "in"
          ? l("Uplata na", "Deposit to")
          : l("Plaćanje iz", "Pay from")}
        <select
          name="account"
          value={paidFrom}
          required={!(tx?.type === "move" && !tx.transfer && type === "move")}
          onChange={(e) => {
            const a = eligible.find((a) => a.id === e.target.value);
            pickCard("");
            pick(e.target.value);
            if (a) setCurr(a.currency);
          }}
        >
          <option value="">{l("Izaberi račun", "Select account")}</option>
          {eligible.map((a) => (
            <option key={a.id} value={a.id}>
              {a.name}
              {a.currency !== s.currency ? " · " + a.currency : ""}
            </option>
          ))}
        </select>
      </label>
      {d.cards?.length ? (
        <label>
          {l("Kartica (opciono)", "Card (optional)")}
          <select
            name="card"
            value={cardId}
            onChange={(e) => {
              const c = d.cards?.find((c) => c.id === e.target.value);
              const a = eligible.find((a) => a.id === c?.account);
              pickCard(e.target.value);
              if (a) {
                pick(a.id);
                setCurr(a.currency);
              }
            }}
          >
            <option value="">—</option>
            {d.cards
              .filter((c) => eligible.some((a) => a.id === c.account))
              .map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} ••{c.last}
                </option>
              ))}
          </select>
        </label>
      ) : null}
      {!old && type === "move" && !repeat && (
        <details>
          <summary>
            {l("Provizija", "Fee")} · {curr}
          </summary>
          <Amount name="fee" required={false} />
          <select name="feeCategory">
            <option value="">
              {l("Kategorija provizije", "Fee category")}
            </option>
            {categories(d, "out")}
          </select>
        </details>
      )}
      {type === "move" && (
        <>
          <label>
            {l("Odredišni račun", "Destination account")}
            <select
              value={destination}
              onChange={(e) => setDest(e.target.value)}
              required={!tx || !!tx.transfer}
            >
              <option value="">—</option>
              {d.accounts
                .filter((a) => !a.archived || a.id === old?.transfer?.to)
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
          {tx && !tx.transfer && (
            <small>
              {l(
                "Stari prenos bez računa ostaje neutralan dok ga ne povežete.",
                "Legacy transfer remains neutral until linked.",
              )}
            </small>
          )}
        </>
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
        {l("Datum", "Date")}
        <input required type="date" name="date" defaultValue={start}
          onChange={e=>setPickedDate(e.currentTarget.value)} />
        {opening && (pickedDate || start) < opening && <small role="alert">
          {l("Izaberi datum od ", "Choose a date on or after ")}{opening}
          {l(" ili proveri izabrani račun.", " or check the selected account.")}
        </small>}
        {!repeat && (pickedDate || start) > today() && <small role="status">
          {l("Buduća stavka ulazi u stanje na izabrani datum.", "This future entry will affect your balance on the selected date.")}
        </small>}
        {type === "in" && !old && !s.noPay && (
          <button
            type="button"
            onClick={(e) => {
              const input = e.currentTarget.form!.elements.namedItem(
                "date",
              ) as HTMLInputElement;
              const date = at(m, s.pay);
              input.value =
                period(date, s.first) === m ? date : at(shift(m, 1), s.pay);
              setPickedDate(input.value);
            }}
          >
            {l("Dan plate", "Payday")} · {s.pay}
          </button>
        )}
      </label>
      {tx && (
        <small>
          {l("Evidentirano", "Recorded")} ·{" "}
          {shortTime(linked?.time ?? tx.created, l)} ·{" "}
          {sourceName(source(d, tx), l)}
        </small>
      )}
      {linked && (
        <details>
          <summary>{l("Povezana poruka", "Linked event")}</summary>
          <p>
            {linked.merchant} · {linked.last ? "•• " + linked.last : ""}{" "}
            {linked.amount && linked.currency
              ? money(linked.amount, linked.currency)
              : ""}
          </p>
        </details>
      )}
      <details open={!!rule}>
        <summary>{l("Više opcija", "More options")}</summary>
        <MemberField value={old?.member} />
        {type === "out" && !repeat && (!tx || canDivide(d, tx)) && (
          <>
            <label className="check">
              <input
                type="checkbox"
                checked={split}
                onChange={(e) => setSplit(e.target.checked)}
              />
              {l("Podeli trošak", "Split expense")}
            </label>
            {split && (
              <>
                <p>
                  {l(
                    "Upiši deo ukupnog iznosa za drugu kategoriju. Ostatak ostaje u prvoj. Čuvaju se dve zasebne stavke.",
                    "Enter the share for the second category. The rest stays in the first. Two independent entries will be saved.",
                  )}
                </p>
                <select required name="partCategory">
                  <option value="">
                    {l("Druga kategorija", "Second category")}
                  </option>
                  {categories(d, "out")}
                </select>
                <Amount name="partAmount" />
              </>
            )}
          </>
        )}
        {type === "out" && (
          <details>
            <summary>{l("Vrsta troška", "Expense classification")}</summary>
            <label>
              {l("Učestalost", "Frequency")}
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
              {l("Namena", "Necessity")}
              <select
                name="necessity"
                defaultValue={old?.classification?.necessity || "unclassified"}
              >
                <option value="unclassified">
                  {l("Nerazvrstano", "Unclassified")}
                </option>
                <option value="essential">{l("Neophodni", "Essential")}</option>
                <option value="discretionary">
                  {l("Diskrecioni", "Discretionary")}
                </option>
              </select>
            </label>
          </details>
        )}
        {!repeat && (
          <details>
            <summary>
              {l(
                "Istorijski kurs / ručna izmena",
                "Historical rates / manual override",
              )}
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
        <label>
          {l("Plaćanje", "Payment")}
          <select
            name="method"
            key={paidFrom + cardId}
            defaultValue={
              paidFrom === old?.account && cardId === (old?.cardId || "")
                ? old?.method
                : cash
                  ? 0
                  : 3
            }
          >
            {methods.map((v, i) => (
              <option value={i} key={v}>
                {v}
              </option>
            ))}
          </select>
        </label>
        <details open={!!old?.notes || !!old?.tags}>
          <summary>{l("Beleška i oznake", "Notes and tags")}</summary>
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
              onChange={(e) => toggle(e.target.checked)}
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
              <input name="end" type="date" defaultValue={rule?.end} />
            </label>
            <label>
              {l(
                "Sledeći datum (podrazumevano početak)",
                "Next date (defaults to start)",
              )}
              <input name="next" type="date" defaultValue={rule?.next} />
            </label>
            <p>
              {l(
                "Sve dospele stavke se knjiže odmah. Za platu je podešen dan",
                "All due entries post immediately. Payday is day",
              )}{" "}
              {s.pay}.
            </p>
          </>
        )}
      </details>{" "}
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
