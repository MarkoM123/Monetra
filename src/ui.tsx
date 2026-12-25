import {
  createContext,
  useContext,
  useEffect,
  useRef,
  type ReactNode,
} from "react";
import { X, Trash2 } from "lucide-react";
import {
  currencies,
  type Data,
  type Settings,
  type Tx,
  type Cat,
  type Rule,
  type Goal,
  type Budget,
} from "./model";
import { source } from "./overview";
import { convert } from "./finance";
export type Editor = {
  tx?: Tx;
  initial?: Tx["type"];
  account?: string;
  observed?: { time: number; date: string };
  rule?: Rule;
  cat?: Cat;
  goal?: Goal;
  budget?: Budget;
  kind: "tx" | "rule" | "cat" | "goal" | "budget" | "fund";
  parent?: string;
  dir?: "in" | "out";
};
export type Filter = { account?: string; category?: string; type?: string };
export type Save = (edit: (data: Data) => void | Data) => Promise<boolean>;
export function format(s: Settings) {
  const l = (sr: string, en: string) => (s.lang === "sr" ? sr : en);
  const money = (n: number, c = s.currency) =>
    !Number.isFinite(n)
      ? "—"
      : new Intl.NumberFormat(s.locale, {
          currency: c,
          style: "currency",
        }).format(n / 100);
  const date = (v: string) =>
    s.format === "iso"
      ? v
      : new Date(v).toLocaleDateString(s.format, { timeZone: "UTC" });
  const month = (m: string) =>
    new Date(m + "-01").toLocaleDateString(l("sr-Latn", "en"), {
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
    open: (e: Editor | null) => void;
    go: (p: string, f?: Filter) => void;
  },
);
export const useApp = () => useContext(Context);
export const pct = (n: number | null) =>
  n === null || !Number.isFinite(n)
    ? "—"
    : Number(n.toFixed(1)).toLocaleString(document.documentElement.lang) + "%";
export const decimal = (n?: number) => (n ? (n / 100).toFixed(2) : "");
export function Amount({
  value,
  name = "amount",
  required = true,
}: {
  value?: number;
  name?: string;
  required?: boolean;
}) {
  return (
    <input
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
            : value > 100
              ? "#ed3956"
              : value > 90
                ? "var(--red)"
                : value >= 70
                  ? "var(--amber)"
                  : "var(--accent)",
        }}
      />
    </div>
  );
}
export function Transactions({ list }: { list: Tx[] }) {
  const { d, s, l, open, date, money, types } = useApp();
  return list.length ? (
    list.map((t) => {
      const a = d.cats.find((x) => x.id === t.category);
      return (
        <button
          className="item"
          key={t.id}
          onClick={() => open({ kind: "tx", tx: t })}
        >
          <i style={{ background: a?.color + "22" }}>{a?.icon || "⇄"}</i>
          <span>
            {t.auto ? "↻ " : ""}
            {t.description || a?.name || types.move}
            <small>
              {date(t.date)} · {a?.name || types.move} ·{" "}
              {d.accounts.find((a) => a.id === t.account)?.name || "—"} ·{" "}
              {source(d, t)}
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
                {t.fx?.source === "legacy-estimate" ? " *" : ""}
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
    <dialog ref={ref} onCancel={() => open(null)}>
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
          <button type="button" aria-label="Close" onClick={() => open(null)}>
            <X />
          </button>
        </header>
        {children}
        <footer>
          {remove && (
            <button
              type="button"
              className="out"
              aria-label="Delete"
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
