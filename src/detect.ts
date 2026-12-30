import { bankText, textKey } from "./serbian";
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
  ["withdrawal", /withdraw|bankomat|\batm\b|podizanje|isplata gotovine/],
  ["cardTransfer", /card.to.card|kartice na karticu/],
  ["transfer", /transfer|prenos|preba[čc]|nalog\b/],
  [
    "deposit",
    /\b(?:deposit|credited|uplata|upla[ćc]eno|priliv|odobrenje ra[čc]una)\b/,
  ],
  ["debit", /\b(?:odliv|isplata|debit(?:ed)?|zadu[žz]enje ra[čc]una)\b/],
  ["fee", /^(?:bankarska )?(?:provizija|naknada|fee)\b/],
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
const merchants: [RegExp, string, string][] = [
  [/^lidl\b/i, "Lidl", "Supermarket"],
  [/^(?:maxi|maksi)\b/i, "Maxi", "Supermarket"],
  [/^tempo\b/i, "Tempo", "Supermarket"],
  [/^(?:idea|ideja)\b/i, "Idea", "Supermarket"],
  [/^univerexport\b/i, "Univerexport", "Supermarket"],
  [/^roda\b/i, "Roda", "Supermarket"],
  [/^dis\b/i, "DIS", "Supermarket"],
  [/^nis petrol\b/i, "NIS Petrol", "Gorivo"],
  [/^omv\b/i, "OMV", "Gorivo"],
  [/^mol(?: petrol)?\b/i, "MOL Petrol", "Gorivo"],
  [/^ikea\b/i, "IKEA", "Oprema za dom"],
  [/^dm\b/i, "DM", "Lična nega"],
  [/^gazprom\b/i, "Gazprom", "Gorivo"],
  [/^netflix\b/i, "Netflix", "Pretplate"],
  [/^spotify\b/i, "Spotify", "Pretplate"],
  [/^wolt\b/i, "Wolt", "Dostava hrane"],
  [/^glovo\b/i, "Glovo", "Dostava hrane"],
  [/^apoteka\b/i, "Apoteka", "Apoteka"],
];
export function merchantCategory(s: string) {
  const key = textKey(s);
  return merchants.find(([r]) => r.test(key))?.[2];
}
export function canonical(s: string) {
  const v = s.trim().replace(/\s+/g, " ");
  const key = textKey(v);
  return merchants.find(([r]) => r.test(key))?.[1] || v;
}
// Verified sender aliases only; no fuzzy matching of untrusted SMS senders.
export function yettelSource(source: string) {
  return ["YettelBank", "Yettel Bank", "YETTELBANK", "Yettel.Bank"].some(
    (name) => source === "sms:direct:" + name,
  );
}
export function sameBankSource(a: string, b: string) {
  return (
    a === b ||
    (yettelSource(a) && yettelSource(b)) ||
    (/^sms:direct:posted$/i.test(a) && /^sms:direct:posted$/i.test(b))
  );
}
function yettelBalances(text: string, code: string) {
  const fields = [...text.matchAll(/(-?\d+(?:[.,]\d+)*)\s+(RSD|EUR)\b/gi)];
  if (
    !fields.length ||
    fields.length > 2 ||
    text.replace(/-?\d+(?:[.,]\d+)*\s+(RSD|EUR)\b/gi, "").trim() ||
    new Set(fields.map((f) => f[2].toUpperCase())).size !== fields.length
  )
    return;
  const parsed = fields.map((f) => {
    const number = f[1].replace(/^-/, "");
    const n = /^0(?:[.,]0{1,2})?$/.test(number) ? 0 : amount(number);
    return {
      currency: f[2].toUpperCase() as "RSD" | "EUR",
      amount: n === undefined ? undefined : f[1].startsWith("-") ? -n : n,
    };
  });
  if (parsed.some((f) => f.amount === undefined)) return;
  const match = parsed.find((f) => f.currency === code);
  if (match && match.amount !== undefined)
    return { currency: match.currency, amount: match.amount };
}
// Recognize only known bank channels. Never normalize the sender itself.
export function bankChannel(source: string) {
  if (yettelSource(source) || source === "rs.yettelbank.app") return "yettel";
  if (
    /^sms:direct:(?:posted|postanska)$/i.test(source) ||
    source === "rs.asseco.android.ae.bps"
  )
    return "bps";
}
export function receiptText(source: string, text: string) {
  const bank = bankChannel(source);
  const app = !source.startsWith("sms:") && bank;
  let clean = bankText(text).replace(/\r\n?/g, "\n");
  // Android appends a title. Strip just one neutral bank name, never a status.
  if (app === "yettel")
    clean = clean.replace(/^(?:Yettel\s*Bank(?:a)?|Jetel banka)\s*\n\s*/i, "");
  if (app === "bps")
    clean = clean.replace(
      /^(?:BP[ŠS]|(?:Banka )?Po[šs]tanska [šs]tedionica|mBanking BP[ŠS])\s*\n\s*/i,
      "",
    );
  if (source === "hr.asseco.android.intesa.isbd.bib")
    clean = clean.replace(/^(?:Banca Intesa|Intesa Mobi)\s*\n\s*/i, "");
  const domestic = !!bank || source === "hr.asseco.android.intesa.isbd.bib";
  const ungroup = (n: string) => n.replace(/[. ]/g, "");
  return domestic
    ? clean
        .replace(
          /(?<![\d.,])([1-9]\d{0,2}(?:\.\d{3})+|[1-9]\d{0,2}(?: \d{3})+)(?=(?:,\d{1,2})? *(?:RSD|din(?:ara)?)\b)/gi,
          ungroup,
        )
        .replace(
          /(\bRSD *-?)([1-9]\d{0,2}(?:\.\d{3})+|[1-9]\d{0,2}(?: \d{3})+)(?=(?:,\d{1,2})?(?:\s|\/|[.!]?$))/gi,
          (_, prefix, n) => prefix + ungroup(n),
        )
    : clean;
}
export function detect({ text, time, ...event }: Raw) {
  const s = receiptText(event.source, text);

  const lower = s.toLowerCase();
  // Exact Intesa receipt; source is independently allowlisted by Android.
  const intesa =
    (event.source.startsWith("sms:direct:") ||
      event.source === "hr.asseco.android.intesa.isbd.bib") &&
    s
      .replace(/\s+/g, " ")
      .match(
        /^potro[sš]nja po kartici (?:\d{6})?\*{4,6}(\d{4}) iznos (\d+(?:[.,]\d+)*) (RSD|EUR|USD|CHF|GBP) datum (\d{2})\.(\d{2})\.(\d{4}) trgovac (.{1,100}?) raspolo[žz]ivo (-?\d+(?:[.,]\d+)*) (RSD|EUR|USD|CHF|GBP) br\.odobr:\s*(?:\[redacted\]|\d{6,12})[.!]?$/i,
      );
  if (intesa) {
    const [, last, paid, code, dd, mm, yyyy, original, balance, balanceCode] =
      intesa;
    const dt = new Date(time);
    const day = new Date(time - dt.getTimezoneOffset() * 60000)
      .toISOString()
      .slice(0, 10);
    const date = [yyyy, mm, dd].join("-");
    const value = amount(paid);
    const n = /^0(?:[.,]0{1,2})?$/.test(balance)
      ? 0
      : amount(balance.replace(/^-/, ""));
    const currency = currencies.find((c) => c === code.toUpperCase());
    const bc = currencies.find((c) => c === balanceCode.toUpperCase());
    const risk =
      !value ||
      n === undefined ||
      !bc ||
      !validDate(date) ||
      date !== day ||
      /\b(?:otp|pin|kod|code|token|lozinka|cvv|cvc|password|odbij\w*|storno|rezerv\w*|refund|naknada|fee|bankomat|atm|transfer|prenos|limit|primer|example|nije)\b|https?:|\[redacted\]|[?]/i.test(
        original,
      );
    return {
      ...event,
      time,
      date: validDate(date) ? date : day,
      type: "card",
      amount: value,
      currency,
      merchant: canonical(original),
      original,
      last,
      ref: undefined,
      score: risk ? 60 : 100,
      risk,
      available:
        !risk && bc && n !== undefined
          ? { currency: bc, amount: balance.startsWith("-") ? -n : n }
          : undefined,
    };
  }
  // Yettel Bank's verified SMS formats, including a dated card receipt with two balances.
  const yettel =
    yettelSource(event.source) || event.source === "rs.yettelbank.app";
  const balanceOnly =
    yettel &&
    s
      .replace(/\s+/g, " ")
      .match(
        /^(?:trenutno )?raspolo[žz]ivo(?: stanje)?(?: je)?\s*:?\s*(.+?)\s*[.!]?$/i,
      );
  if (balanceOnly) {
    const available =
      yettelBalances(balanceOnly[1], "RSD") ??
      yettelBalances(balanceOnly[1], "EUR");
    if (available)
      return {
        ...event,
        time,
        date: new Date(time - new Date(time).getTimezoneOffset() * 60000)
          .toISOString()
          .slice(0, 10),
        type: "balance",
        merchant: "",
        original: "",
        score: 100,
        risk: false,
        available,
        amount: undefined,
        currency: undefined,
        last: undefined,
        ref: undefined,
      };
  }
  const cardReceipt = yettel
    ? s
        .replace(/\s+/g, " ")
        .match(
          /^karticom (?:\d{4})?\*{4}(\d{4})[ ,]+iznos\s*:?\s*(\d+(?:[.,]\d+)*) (RSD|EUR)[ ,]+(\d{2})\.(\d{2})\.(\d{4})\.?[ ,]+(?:\d{1,5} - )?(.{1,100}?)\s*[.,]?\s+trenutno raspolo[žz]ivo(?: stanje)?(?: je)?\s*:?\s*(.*?)\s*[.!]?$/i,
        )
    : null;
  const incoming = yettel
    ? s
        .replace(/\s+/g, " ")
        .match(
          /^na (?:tvoj|va[šs]) teku[ćc]i ra[čc]un je upla[ćc]eno (\d+(?:[.,]\d+)*) (RSD|EUR)[.,]?\s+trenutno raspolo[žz]ivo stanje(?: je)?\s*:?\s*(.*?)\s*[.!]?$/i,
        )
    : null;
  if (cardReceipt || incoming) {
    const dt = new Date(time);
    const day = new Date(time - dt.getTimezoneOffset() * 60000)
      .toISOString()
      .slice(0, 10);
    const code = (cardReceipt ? cardReceipt[3] : incoming![2]).toUpperCase() as
      "RSD" | "EUR";
    const value = amount(cardReceipt ? cardReceipt[2] : incoming![1]);
    const date = cardReceipt
      ? [cardReceipt[6], cardReceipt[5], cardReceipt[4]].join("-")
      : day;
    const original = cardReceipt ? cardReceipt[7].trim() : "";
    const available = yettelBalances(
      cardReceipt ? cardReceipt[8] : incoming![3],
      code,
    );
    const risk =
      !value ||
      !available ||
      !validDate(date) ||
      date !== day ||
      /\b(?:otp|pin|kod|code|token|lozinka|cvv|cvc|password|passcode|odbij\w*|storno|rezerv\w*|pending|refund|povra\w*|naknada|fee|bankomat|atm|transfer|prenos|limit|primer|example|nije)\b|https?:|\d{6,}|\[redacted\]|[?]/i.test(
        original,
      );
    return {
      ...event,
      time,
      date: validDate(date) ? date : day,
      type: !cardReceipt
        ? "deposit"
        : /\b(?:atm|bankomat)\b/i.test(original)
          ? "withdrawal"
          : "card",
      amount: value,
      currency: code,
      merchant: cardReceipt ? canonical(original) : "Uplata na račun",
      original,
      last: cardReceipt ? cardReceipt[1] : undefined,
      ref: undefined,
      score: risk ? 60 : 100,
      risk,
      available: risk ? undefined : available,
    };
  }
  // A balance suffix is never a purchase amount. Status checks still inspect the whole message.
  // BPŠ POSTED card receipt: exact fields, no arbitrary currency/amount guesses.
  // Android masks the six-digit prefix before storage. Raw synthetic previews are accepted too.
  const postedSource = /^sms:direct:(?:posted|postanska)$/i.test(event.source);
  const bankPush = event.source === "rs.asseco.android.ae.bps";
  // A BPŠ account debit has no merchant or card identity. Preserve that distinction.
  const outflow =
    (postedSource || bankPush) &&
    s
      .replace(/\s+/g, " ")
      .match(
        /^evidentiran je (?:odliv sa ra[čc]una|priliv na ra[čc]una?)(?: (?:\[redacted\]|\d{12,22}|[.*Xx]+))? u iznosu od (\d+(?:[.,]\d+)*) (?:RSD|din(?:ara)?)\.?\s*(?:trenutno )?raspolo[žz]ivo stanje(?: je)?\s*:?\s*(-?\d+(?:[.,]\d+)*) (?:RSD|din(?:ara)?)\.?$/i,
      );
  if (outflow) {
    const value = amount(outflow[1]),
      balance = outflow[2].replace(/^-/, "");
    const actual = /^0(?:[.,]0{1,2})?$/.test(balance) ? 0 : amount(balance);
    const dt = new Date(time);
    return {
      ...event,
      time,
      date: new Date(time - dt.getTimezoneOffset() * 60000)
        .toISOString()
        .slice(0, 10),
      type: /priliv na/i.test(s) ? "deposit" : "debit",
      currency: "RSD" as const,
      amount: value,
      merchant: "",
      original: "",
      last: undefined,
      ref: undefined,
      risk: !value || actual === undefined,
      score: !value || actual === undefined ? 60 : 100,
      available:
        !value || actual === undefined
          ? undefined
          : {
              currency: "RSD" as const,
              amount: outflow[2].startsWith("-") ? -actual : actual,
            },
    };
  }
  const posted =
    (postedSource || bankPush) &&
    s.match(
      /^pla[ćc]eno kart\.br\. (?:\d{6}_|\*{4})(\d{4})\s*[\/\n]+\s*\d{1,5} - ([^/\n]{1,80})\s*[\/\n]+\s*([^/\n]{1,80})\s*[\/\n]+\s*(RSD|EUR|USD|GBP|CHF) (\d+(?:[.,]\d+)*)\s*[\/\n]+\s*raspolo[žz]ivo:\s*(RSD|EUR|USD|GBP|CHF) (-?\d+(?:[.,]\d+)*)[.!]?$/i,
    );
  if (posted) {
    const [, last, original, city, code, paid, balanceCode, balance] = posted;
    const dt = new Date(time);
    const date = new Date(time - dt.getTimezoneOffset() * 60000)
      .toISOString()
      .slice(0, 10);
    const value = amount(paid);
    const currency = currencies.find((c) => c === code.toUpperCase());
    const merchant = canonical(original);
    // Fail closed on malformed money, auth/status prose or unmasked identifiers in fields.
    const bank = /^-?0(?:[.,]0{1,2})?$/.test(balance)
      ? 0
      : amount(balance.replace(/^-/, ""));
    const risk =
      !value ||
      bank === undefined ||
      code.toUpperCase() !== balanceCode.toUpperCase() ||
      /\b(?:otp|pin|kod|code|token|lozinka|cvv|cvc|password|passcode|odbij\w*|storno|rezerv\w*|pending|refund|povra\w*|naknada|fee|bankomat|atm|transfer|prenos|limit|primer|example|nije)\b|https?:|\d{6,}|\[redacted\]|[?]/i.test(
        original + " " + city,
      );
    return {
      ...event,
      time,
      date,
      type: /\b(?:atm|bankomat)\b/i.test(original) ? "withdrawal" : "card",
      available:
        !risk && currency && bank !== undefined
          ? { currency, amount: balance.startsWith("-") ? -bank : bank }
          : undefined,
      amount: value,
      currency,
      merchant,
      original: original.trim(),
      last,
      ref: undefined,
      score: risk ? 60 : 100,
      risk,
    };
  }
  const purchase = s
    .split(
      /\b(?:(?:trenutno|novo|preostalo)\s+)?(?:raspolo[žz]iv\w*|stanje|(?:available\s+)?balance)\b/i,
      1,
    )[0]
    .trim();
  const status = types.find(([, r]) => r.test(lower))?.[0];
  const primary = types.find(([, r]) => r.test(purchase.toLowerCase()))?.[0];
  const cardText = /\bkarticom\b/i.test(purchase);
  const debit = /\bevidentiran\s+je\s+odliv\s+sa\s+ra[čc]una+\b/i.test(
    purchase,
  );
  const labeled = purchase.match(
    /\biznos(?:u)?\s*(?:od\s+)?[:=]?\s*(?:(RSD|EUR|USD|GBP|CHF)\s*)?(\d+(?:[.,]\d+)*)(?!\d|[.,]\d)\s*(?:(RSD|EUR|USD|GBP|CHF|din(?:ara)?)\b\.?)?\s*[,;:]?\s*(.*)$/i,
  );
  const purchaseType =
    primary || (cardText && labeled ? "card" : debit ? "debit" : undefined);
  // A balance suffix cannot change the direction of a transaction.
  const type =
    status && ["failed", "pending", "refund", "reversal"].includes(status)
      ? status
      : purchaseType || (status === "balance" ? "balance" : "unknown");
  const codes = currencies.join("|");
  const money = [
    ...purchase.matchAll(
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
  const dinarDebit =
    debit &&
    !money.length &&
    !labeled?.[1] &&
    /^din(?:ara)?$/i.test(labeled?.[3] || "") &&
    !/[$€£]|\b(?:USD|GBP|EUR|CHF|HUF|BAM|TRY|CAD|AUD|JPY|CNY|PLN|RON|HRK)\b/i.test(
      purchase,
    );
  const code =
    dinarDebit ||
    (cardText &&
      !!bankChannel(event.source) &&
      !money.length &&
      /^din(?:ara)?$/i.test(labeled?.[3] || ""))
      ? "RSD"
      : (m?.[1] || m?.[4])?.toUpperCase();
  const currency = currencies.find(
    (c) => c === (code === "€" ? "EUR" : code === "£" ? "GBP" : code),
  );
  const labeledAmount =
    (cardText || debit) && labeled ? amount(labeled[2]) : undefined;
  const value =
    money.length > 1 ? undefined : m ? amount(m[2] || m[3]) : labeledAmount;
  const tail =
    cardText && labeled
      ? labeled[4]
          .replace(
            /^(?:(?:na|kod)\s+)?(?:prodajnom mestu|prodajno mesto|trgovac|pos terminalu?|mesto)\s*[:=]?\s*/i,
            "",
          )
          .split(/[;\n]|,\s*(?:datum|vreme|ref)|\s+\d{1,2}[./]\d{1,2}[./]/i)[0]
          .replace(/[.,\s]+$/, "")
          .trim()
      : "";
  const original = (
    purchase.match(
      /(?:\bat |merchant\s*[:=] ?|pos terminalu? |trgovac: ?)([^\n,.;]{1,80}?)(?= je |[.,;\n]|$)/i,
    )?.[1] ||
    (tail.length <= 80 && !/\d{6}|\[redacted\]/i.test(tail) ? tail : "")
  ).trim();
  const merchant = canonical(original);
  const endings = [
    ...purchase.matchAll(
      /(?:[*•x]{2,}\s*|ending in |karticom\s+(?:br(?:oj)?\.?\s*)?)(\d{4})\b/gi,
    ),
  ];
  const last = !debit && endings.length === 1 ? endings[0][1] : undefined;
  const ref = s.match(
    /\b(?:ref(?:erence)?|referenca)[:# ]+([\w-]{3,40})/i,
  )?.[1];
  const dt = new Date(time),
    day = new Date(time - dt.getTimezoneOffset() * 60000)
      .toISOString()
      .slice(0, 10);
  const dates = [
    ...purchase.matchAll(
      /\b(?:(\d{1,2})[./](\d{1,2})[./](\d{4})|\d{4}-\d\d-\d\d)\b/g,
    ),
  ];
  const supplied = dates[0];
  const date = supplied?.[3]
    ? [
        supplied[3],
        supplied[2].padStart(2, "0"),
        supplied[1].padStart(2, "0"),
      ].join("-")
    : supplied?.[0] || day;
  const forGrouping = s.replace(/\b\d{1,2}[./]\d{1,2}[./]\d{4}\b/g, "DATE");
  const genericCard =
    /^\s*karticom\s+(?:br(?:oj)?\.?\s*)?(?:[*•x]{2,} *)?\d{4}[ ,]+iznos\b/i.test(
      purchase,
    );
  const unsafeCard =
    cardText &&
    !!labeled &&
    (!genericCard ||
      !tail ||
      /^[+−-]|\b(?:akcija|popust|ponuda|mogu[ćc]e|probna|test|promo|ako|primer|planirano|potro[šs]i)\b/i.test(
        purchase,
      ));

  const risk =
    dates.length > 1 ||
    unsafeCard ||
    endings.length > 1 ||
    (labeledAmount !== undefined && value !== labeledAmount) ||
    /\b(?:provizija|naknada|fee|otp|kod|pin|lozinka|password|code|rezervacija|pokusaj|upit|možete|mozete|isplata|potvrdi)\b|https?:|\d{12,}/i.test(
      s,
    ) ||
    (cardText && !!labeled && /\d+[.,]\d{1,2}\b|\b\d{4,}\b/.test(tail)) ||
    /(?:^|[^a-z])(?:no|rejected|unsuccessful|void|blokiran|odbijen|nije|neuspešno|neuspesno|pokušaj|pokusaj|unsuccessful|error|expired|fraud|otkazano|povrat|unsuccessful)(?:$|[^a-z])/i.test(
      s,
    ) ||
    /(\d[ '’]\d|\d\.\d+\.\d+|\d,\d+,\d+|\*\*\d{4}.*\*\*\d{4}|\d[.,]\s+\d)/.test(
      forGrouping,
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
