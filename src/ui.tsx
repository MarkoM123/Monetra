import {
  createContext,
  useContext,
  useEffect,
  useRef,
  type ReactNode,
} from "react";
import {
  X,
  Trash2,
  Utensils,
  ArrowLeftRight,
  ShoppingCart,
  Tag,
  Fuel,
  Car,
  HeartPulse,
} from "lucide-react";
import {
  currencies,
  accountTypes,
  assetTypes,
  type Data,
  type Settings,
  type Tx,
  type Cat,
  type Rule,
  type Goal,
  type Budget,
} from "./model";
import { textKey } from "./serbian";
import { convert } from "./finance";
type Translate = (sr: string, en: string) => string;
export function typeName(t: typeof accountTypes[number], l: Translate) {
  const i = accountTypes.indexOf(t);
  return l(
    ["Tekući", "Štedni", "Gotovina", "Kreditna kartica", "Investicioni", "Ostalo", "Devizni", "Elektronski novčanik"][i],
    ["Checking", "Savings", "Cash", "Credit card", "Investment", "Other", "Foreign currency", "Digital wallet"][i],
  );
}
export function assetName(t: typeof assetTypes[number], l: Translate) {
  const i = assetTypes.indexOf(t);
  return l(
    ["ETF", "Akcije", "Obveznice", "Zlato", "Srebro", "Kriptovalute", "Ostalo"][i],
    ["ETF", "Stocks", "Bonds", "Gold", "Silver", "Crypto", "Other"][i],
  );
}
export function sourceName(src: string, l: Translate) {
  switch (src) {
    case "SMS": return "SMS";
    case "push": return l("Bankarsko obaveštenje", "Bank notification");
    case "recurring": return l("Ponavljajuća transakcija", "Scheduled entry");
    case "statement": return l("Izvod", "Statement");
    default: return l("Ručno", "Manual");
  }
}
export function relativeDay(n: number, l: Translate, now = new Date()) {
  const date = new Date(n).toDateString();
  if (date === now.toDateString()) return l("Danas", "Today");
  const yesterday = new Date(now);
  yesterday.setDate(yesterday.getDate() - 1);
  return date === yesterday.toDateString() ? l("Juče", "Yesterday") : "";
}
export function shortTime(n: number, l: Translate) {
  const locale = l("sr-Latn-RS", "en"), day = relativeDay(n, l);
  const date = new Date(n);
  if (day) return day + l(" u ", " at ") + date.toLocaleTimeString(locale, {
    hour: "2-digit", minute: "2-digit",
  });
  return date.toLocaleString(locale, {
    dateStyle: "short", timeStyle: "short",
  });
}
export type Editor = {
  tx?: Tx;
  initial?: Tx["type"];
  account?: string;
  observed?: { time: number; date: string };
  rule?: Rule;
  suggestion?: Rule;
  cat?: Cat;
  goal?: Goal;
  budget?: Budget;
  kind: "tx" | "rule" | "cat" | "goal" | "budget" | "fund";
  parent?: string;
  dir?: "in" | "out";
};
export type Filter = {
  focus?: string;
  receipt?: string;
  account?: string;
  category?: string;
  type?: string;
};
export type Save = (
  edit: (data: Data) => void | Data,
  onError?: (message: string) => void,
  manual?: boolean,
) => Promise<boolean>;
export function format(s: Settings, masked = false) {
  const l = (sr: string, en: string) => (s.lang === "sr" ? sr : en);
  const money = (n: number, c = s.currency) =>
    masked
      ? "•••••• " + c
      : !Number.isFinite(n)
        ? "—"
        : new Intl.NumberFormat(s.lang === "sr" ? "sr-Latn-RS" : s.locale, {
            currencyDisplay: "code",
            minimumFractionDigits:
              c === "RSD" && Number.isInteger(n / 100) ? 0 : 2,
            currency: c,
            style: "currency",
          }).format(n / 100);
  const date = (v: string) =>
    s.format === "iso"
      ? v
      : new Date(v).toLocaleDateString(s.format === "sr-RS" ? "sr-Latn-RS" : s.format, { timeZone: "UTC" });
  const month = (m: string) =>
    new Date(m + "-01").toLocaleDateString(l("sr-Latn-RS", "en"), {
      month: "long",
      year: "numeric",
      timeZone: "UTC",
    });
  const methods = l(
    "Gotovina,Debitna kartica,Kreditna kartica,Bankovni prenos,Ostalo",
    "Cash,Debit card,Credit card,Bank transfer,Other",
  ).split(",");
  const types = {
    out: l("Rashod", "Expense"),
    in: l("Prihod", "Income"),
    move: l("Prenos", "Transfer"),
  };
  return { l, money, date, month, methods, types };
}
export const Context = createContext(
  {} as ReturnType<typeof format> & {
    d: Data;
    s: Settings;
    m: string;
    save: Save;
    entrySource: (tx: Tx) => string;
    open: (e: Editor | null) => void;
    go: (p: string, f?: Filter) => void;
  },
);
export const useApp = () => useContext(Context);
export const pct = (n: number | null) =>
  document.documentElement.dataset.masked === "true" ? "•••" :
  n === null || !Number.isFinite(n)
    ? "—"
    : Number(n.toFixed(1)).toLocaleString(document.documentElement.lang) + "%";
export const decimal = (n?: number) => (n ? (n / 100).toFixed(2) : "");
export function Amount({
  focus = false,
  value,
  name = "amount",
  required = true,
}: {
  focus?: boolean;
  value?: number;
  name?: string;
  required?: boolean;
}) {
  const { l } = useApp();
  return (
    <input
      aria-label={name === "amount" ? l("Iznos", "Amount") : undefined}
      autoFocus={focus}
      required={required}
      placeholder="0,00"
      name={name}
      defaultValue={decimal(value)}
      inputMode="decimal"
      maxLength={18}
    />
  );
}
export function Currency({ value }: { value?: Settings["currency"] }) {
  const { s } = useApp();
  return (
    <select name="currency" defaultValue={value || s.currency}>
      {currencies.map((c) => (
        <option key={c}>{c}</option>
      ))}
    </select>
  );
}
export function ordered(d: Data, type: string, all = false) {
  const list = d.cats
    .filter((a) => a.type === type && (all || !a.archived))
    .sort((a, b) => a.order - b.order);
  return list
    .filter((a) => !a.parent)
    .flatMap((a) => [a, ...list.filter((b) => b.parent === a.id)]);
}
export function categories(
  d: Data,
  type: string,
  all = false,
  keep?: string | null,
) {
  return ordered(d, type, true)
    .filter(
      (a) =>
        all ||
        keep === a.id ||
        (!a.archived && !d.cats.find((b) => b.id === a.parent)?.archived),
    )
    .map((a) => (
      <option key={a.id} value={a.id}>
        {a.parent ? " ↳ " : ""}
        {a.icon} {a.name}
        {a.archived ? " (×)" : ""}
      </option>
    ));
}
export function Line({ a, b }: { a: ReactNode; b: ReactNode }) {
  return (
    <div className="line">
      <span>{a}</span>
      <strong>{b}</strong>
    </div>
  );
}
export function Bar({
  value,
  good = false,
}: {
  value: number;
  good?: boolean;
}) {
  return (
    <div className="track">
      <div
        style={{
          width:
            Math.max(0, Math.min(Number.isFinite(value) ? value : 0, 100)) +
            "%",
          background: good
            ? "var(--green)"
            : value >= 100
              ? "#ed3956"
              : value >= 90
                ? "#ef832d"
                : value >= 70
                  ? "var(--amber)"
                  : "var(--accent)",
        }}
      />
    </div>
  );
}
export function Transactions({ list, grouped = false }: { list: Tx[]; grouped?: boolean }) {
  const { d, s, l, open, date, money, types, entrySource } = useApp();
  return list.length ? (
    list.map((t) => {
      const a = d.cats.find((x) => x.id === t.category);
      const src = entrySource(t);
      const icon = textKey(a?.name || "");
      const Icon =
        t.type === "move"
          ? ArrowLeftRight
          : /hran|food/.test(icon)
            ? Utensils
            : /namir|grocer/.test(icon)
              ? ShoppingCart
              : /goriv|fuel/.test(icon)
                ? Fuel
                : /auto|car/.test(icon)
                  ? Car
                  : /zdrav|health/.test(icon)
                    ? HeartPulse
                    : Tag;
      return (
        <button
          className="item"
          key={t.id}
          onClick={() => open({ kind: "tx", tx: t })}
        >
          <i style={{ background: a?.color + "22" }}>
            <Icon size={19} />
          </i>
          <span>
            {t.auto ? "↻ " : ""}
            {t.description || a?.name || types.move}
            <small>
              {!grouped && date(t.date) + " · "}
              {t.description && a && a.name !== t.description
                ? a.name + " · "
                : ""}
              {d.accounts.find((a) => a.id === t.account)?.name || "—"} ·{" "}
              {t.transfer
                ? "→ " +
                  (d.accounts.find((a) => a.id === t.transfer?.to)?.name ||
                    "") +
                  " · "
                : ""}
              {sourceName(src, l)}
            </small>
          </span>
          <strong className={t.type}>
            {t.type === "out" ? "−" : t.type === "in" ? "+" : ""}
            {money(t.amount, t.currency)}
            {t.currency !== s.currency && (
              <small>
                {Number.isFinite(convert(s, t))
                  ? "≈ " + money(convert(s, t))
                  : l("Nema kursa", "Missing rate")}
                {t.fx?.source === "legacy-estimate" ? " *" :
                  t.fx?.source === "nbs" ? " · NBS" : ""}
              </small>
            )}
          </strong>
        </button>
      );
    })
  ) : (
    <p>
      {l(
        "Nema transakcija za ovaj period.",
        "No transactions for this period.",
      )}
    </p>
  );
}
export function Sheet({
  title,
  children,
  submit,
  submitLabel,
  remove,
}: {
  title: string;
  children: ReactNode;
  submitLabel?: string;
  submit: (f: FormData) => void;
  remove?: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null),
    { open, l } = useApp();
  useEffect(() => {
    ref.current!.showModal();
  }, []);
  return (
    <dialog aria-label={title} ref={ref} onCancel={() => open(null)}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          try {
            submit(new FormData(e.currentTarget));
          } catch (err) {
            alert(String(err));
          }
        }}
      >
        <header>
          <h2>{title}</h2>
          <button type="button" aria-label={l("Zatvori", "Close")} onClick={() => open(null)}>
            <X />
          </button>
        </header>
        {children}
        <footer>
          {remove && (
            <button
              type="button"
              className="out"
              aria-label={l("Obriši", "Delete")}
              onClick={() => {
                if (confirm(l("Trajno obrisati?", "Permanently delete?")))
                  remove();
              }}
            >
              <Trash2 />
            </button>
          )}
          <button className="primary">
            {submitLabel || l("Sačuvaj", "Save")}
          </button>
        </footer>
      </form>
    </dialog>
  );
}
