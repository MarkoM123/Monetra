import { parseMoney } from "./finance";
import { currencies, validDate } from "./model";
export type Raw = {
  id: string;
  key: string;
  source: string;
  time: number;
  text: string;
};
export function amount(raw: string) {
  let s = raw.trim();
  if (/^\d{1,3}(\.\d{3})+,\d{1,2}$/.test(s)) s = s.replaceAll(".", "");
  else if (/^\d{1,3}(,\d{3})+\.\d{1,2}$/.test(s)) s = s.replaceAll(",", "");
  else if (!/^\d+([.,]\d{1,2})?$/.test(s)) return;
  try {
    const n = parseMoney(s);
    return n <= 99999999999999 ? n : undefined;
  } catch {
    return;
  }
}
const types = [
  [
    "failed",
    /failed|declined|denied|rejected|not processed|not successful|nije izvrš|nije izvrs|nije odobren|odbačen|odbacen|otkazana|unsuccessful|odbij|neuspe|neuspje|nije uspe|nije realiz|not (?:approved|completed)|insufficient|nedovolj/,
  ],
  [
    "pending",
    /pending|authori[sz]|rezerv|na čekanju|na cekanju|obradi|autoriz|hold|processing|request|zahtev/,
  ],
  ["refund", /refund|povra[ćc]aj|povrat/],
  ["reversal", /revers|storno|poni[šs]t|cancel/],
  ["repayment", /credit card (payment|repayment)|otplat|izmirenje/],
  ["withdrawal", /withdraw|bankomat|\batm\b|podizanje/],
  ["cardTransfer", /card.to.card|kartice na karticu/],
  ["transfer", /transfer|prenos|preba[čc]|nalog/],
  ["deposit", /deposit|credited|uplata|priliv/],
  ["balance", /balance|stanje|raspolo[žz]/],
  [
    "card",
    /card (?:was )?charged|purchase approved|kartic.*zadu[žz]|pos terminal.*uspe[šs]/,
  ],
  [
    "completed",
    /payment .*completed|pla[ćc]anje .*uspe[šs]|transakcija .*uspe[šs]/,
  ],
] as const;
export function canonical(s: string) {
  const v = s.trim().replace(/\s+/g, " ");
  return (
    [/^lidl\b/i, /^maxi\b/i, /^nis petrol\b/i, /^netflix\b/i]
      .map((r, i) =>
        r.test(v) ? ["Lidl", "Maxi", "NIS Petrol", "Netflix"][i] : "",
      )
      .find(Boolean) || v
  );
}
export function detect({ text, time, ...event }: Raw) {
  const s = text
      .normalize("NFKC")
      .replace(/[ \t]+/g, " ")
      .trim(),
    lower = s.toLowerCase();
  const type = types.find(([, r]) => r.test(lower))?.[0] || "unknown";
  const codes = currencies.join("|");
  const money = [
    ...s.matchAll(
      new RegExp(
        "(" +
          codes +
          "|€|£)\\s*(\\d+(?:[.,]\\d+)*)|(\\d+(?:[.,]\\d+)*)\\s*(" +
          codes +
          "|€|£)",
        "gi",
      ),
    ),
  ];
  const m = money.length === 1 ? money[0] : undefined;
  const code = (m?.[1] || m?.[4])?.toUpperCase();
  const currency = currencies.find(
    (c) => c === (code === "€" ? "EUR" : code === "£" ? "GBP" : code),
  );
  const value = m ? amount(m[2] || m[3]) : undefined;
  const original = (
    s.match(
      /(?:\bat |merchant\s*[:=] ?|pos terminalu? |trgovac: ?)([^\n,.;]{1,80}?)(?= je |[.,;\n]|$)/i,
    )?.[1] || ""
  ).trim();
  const merchant = canonical(original);
  const last = s.match(/(?:[*•x]{2,}|ending in )(\d{4})\b/i)?.[1];
  const ref = s.match(
    /\b(?:ref(?:erence)?|referenca)[:# ]+([\w-]{3,40})/i,
  )?.[1];
  const dt = new Date(time),
    day = new Date(time - dt.getTimezoneOffset() * 60000)
      .toISOString()
      .slice(0, 10);
  const supplied = s.match(/\b(\d\d)[./](\d\d)[./](\d{4})\b/);
  const date = supplied
    ? [supplied[3], supplied[2], supplied[1]].join("-")
    : s.match(/\b\d{4}-\d\d-\d\d\b/)?.[0] || day;
  const risk =
    /(?:^|[^a-z])(?:no|rejected|unsuccessful|void|blokiran|odbijen|nije|neuspešno|neuspesno|pokušaj|pokusaj|unsuccessful|error|expired|fraud|otkazano|povrat|unsuccessful)(?:$|[^a-z])/i.test(
      s,
    ) ||
    /(\d[ '’]\d|\d\.\d+\.\d+|\d,\d+,\d+|\*\*\d{4}.*\*\*\d{4}|\d[.,]\s+\d)/.test(
      s,
    ) ||
    /\b(?:JPY|CAD|AUD|BAM|HRK|HUF|RON|TRY|CNY|PLN)\b/i.test(s) ||
    /\d \d{3}\b|[?]|(?:not|nije|nije bilo|never|ako|if|attempt|limit|example|primer|do not|nije uspešna)\b|[$]/i.test(
      s,
    ) ||
    !validDate(date) ||
    date !== day;
  const evidence = [
    !!value,
    !!currency,
    type !== "unknown",
    !!merchant,
    !!last || !!ref,
  ];
  return {
    ...event,
    time,
    date: validDate(date) ? date : day,
    type,
    amount: value,
    currency,
    merchant,
    original,
    last,
    ref,
    score: evidence.filter(Boolean).length * 20,
    risk,
  };
}
