import { useState } from "react";
import { Amount, Currency, Sheet, categories, useApp, type Editor } from "./ui";
import { uid, type Tx, type Data } from "./model";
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
  const { d, s, m, l, methods, types } = useApp(),
    finish = useFinish();
  const old = tx || rule;
  const [type, set] = useState<Tx["type"]>(old?.type || "out"),
    [repeat, toggle] = useState(kind === "rule");
  const start =
    tx?.date ||
    rule?.start ||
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
        const item = {
          id: old?.id || uid(),
          type,
          amount: amount(f),
          currency: currency(f),
          category: get(f, "category") || null,
          description: get(f, "description"),
          method: +get(f, "method"),
          notes: get(f, "notes"),
          tags: get(f, "tags"),
        };
        finish((d) => {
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
      <div className="pair cash">
        <Amount value={old?.amount} />
        <Currency value={old?.currency} />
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
      <div className="pair">
        <label>
          {l("Datum", "Date")}
          <input required type="date" name="date" defaultValue={start} />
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
        <label>
          {l("Plaćanje", "Payment")}
          <select name="method" defaultValue={old?.method}>
            {methods.map((v, i) => (
              <option value={i} key={v}>
                {v}
              </option>
            ))}
          </select>
        </label>
      </div>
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
