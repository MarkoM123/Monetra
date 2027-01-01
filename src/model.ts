import { z } from "zod";
export const currencies = ["EUR", "RSD", "USD", "CHF", "GBP"] as const;
export const currencySchema = z.enum(currencies);
const currency = currencySchema,
  id = z.uuid(),
  name = z.string().trim().min(1).max(80),
  note = z.string().max(1000);
export const validDate = (s: string) =>
  /^[1-9]\d{3}-\d\d-\d\d$/.test(s) &&
  Number.isFinite(Date.parse(s)) &&
  new Date(s).toISOString().startsWith(s);
const date = z.string().refine(validDate),
  month = z.string().refine((m) => validDate(m + "-01"));
const amount = z.int().positive().max(99999999999999),
  day = z.int().min(1).max(31);
const kind = z.enum(["in", "out", "move"]);
const cat = z.strictObject({
  id,
  name,
  type: kind,
  parent: id.nullable(),
  color: z.string().regex(/^#[0-9a-f]{6}$/i),
  icon: z.string().min(1).max(12),
  archived: z.boolean(),
  order: z.int(),
});
export const ratesSchema = z
  .record(currency, z.int().min(0).max(100000000000))
  .refine((r) => r.EUR === 1000000);
export const fxSchema = z.strictObject({
  date,
  rates: ratesSchema,
  nbsQuotes: z.array(currencySchema).max(4).optional(),
  source: z.enum([
    "nbs",
    "manual",
    "legacy-estimate",
    "configured",
    "provider",
    "missing",
  ]),
});
export const accountTypes = [
  "checking",
  "savings",
  "cash",
  "credit",
  "investment",
  "other",
  "foreign",
  "wallet",
] as const;
const account = z.strictObject({
  member: id.optional(),
  institution: name.optional(),
  icon: z.string().max(8).optional(),
  color: z
    .string()
    .regex(/^#[0-9a-f]{6}$/i)
    .optional(),
  included: z.boolean().optional(),
  rank: z.int().optional(),
  tolerance: z.int().nonnegative().optional(),
  checks: z
    .array(
      z.strictObject({
        id,
        at: z.int(),
        date,
        bank: z.int(),
        ledger: z.int(),
        action: z.enum(["check", "adjust", "dismiss", "later", "link", "reverted"]),
        revertedAt: z.int().optional(),
        reason: note,
        event: z.string().optional(),
        transaction: id.optional(),
      }),
    )
    .optional(),
  id,
  name,
  type: z.enum(accountTypes),
  currency,
  opening: z.int().min(-99999999999999).max(99999999999999),
  opened: date,
  created: date,
  archived: z.boolean(),
  default: z.boolean(),
});
const transfer = z.strictObject({ to: id, received: amount });
const classification = z.strictObject({
  frequency: z.enum(["fixed", "variable"]),
  necessity: z.enum(["essential", "discretionary", "unclassified"]),
});
export const assetTypes = [
  "ETF",
  "stock",
  "bond",
  "gold",
  "silver",
  "crypto",
  "other",
] as const;
const valuation = z.strictObject({
  date,
  price: z.int().nonnegative().max(99999999999999),
  fx: fxSchema,
});
const sale = z.strictObject({
  id,
  date,
  quantity: amount,
  price: amount,
  fees: z.int().nonnegative().max(99999999999999),
  fx: fxSchema,
  account: id.nullable(),
});
const asset = z.strictObject({
  id,
  name,
  type: z.enum(assetTypes),
  quantity: amount,
  price: amount,
  fees: z.int().nonnegative().max(99999999999999),
  date,
  currency,
  fx: fxSchema,
  account: id.nullable(),
  vals: z.array(valuation),
  sales: z.array(sale),
});
const item = {
  member: id.optional(),
  id,
  type: kind,
  amount,
  currency,
  category: id.nullable(),
  description: note,
  notes: note,
  tags: note,
  method: z.int().min(0).max(4),
  account: id.optional(),
  cardId: id.optional(),
  transfer: transfer.optional(),
  classification: classification.optional(),
};
const tx = z.strictObject({
  ...item,
  date,
  auto: id.nullable(),
  created: z.int(),
  fx: fxSchema.optional(),
});
const rule = z.strictObject({
  subscription: z.enum(["tracking","paused","cancelled","declined"]).optional(),
  ...item,
  start: date,
  end: date.or(z.literal("")),
  next: date,
  active: z.boolean(),
  unit: z.enum(["day", "week", "month", "year"]),
  step: z.int().min(1).max(365),
  last: date.or(z.literal("")),
});
const goal = z.strictObject({
  id,
  name,
  icon: note,
  target: amount,
  current: amount.or(z.literal(0)),
  currency,
  deadline: date,
  description: note,
  opened: date,
});
const budget = z.strictObject({
  id,
  month,
  category: id.nullable(),
  amount,
  currency,
});
export const sections = [
  "alerts",
  "balance",
  "flow",
  "quick",
  "budget",
  "accounts",
  "recent",
  "daily",
  "upcoming",
  "payday",
  "subscriptions",
  "portfolio",
] as const;
export const purposes = ["food", "home", "bills", "travel", "kids", "other"] as const;
const purpose = z.enum(purposes);
const sharedExpense = z.strictObject({ id, date, purpose, amount });
const contribution = z.strictObject({
  items: z.array(sharedExpense).max(32).optional(),
  id,
  name,
  revision: z.int().positive(),
  income: z.int().nonnegative(),
  expense: z.int().nonnegative(),
}).refine((p) => !p.items || (
  new Set(p.items.map((i) => i.id)).size === p.items.length &&
  p.items.reduce((n, i) => n + i.amount, 0) <= p.expense
));
export const familyPacket = z
  .strictObject({
    format: z.literal("monetra-household-1"),
    group: id,
    month,
    first: day,
    currency,
    people: z.array(contribution).min(1).max(40),
  })
  .refine(
    (x) =>
      new Set(x.people.map((p) => p.id)).size === x.people.length &&
      Number.isSafeInteger(x.people.reduce((n, p) => n + p.income, 0)) &&
      Number.isSafeInteger(x.people.reduce((n, p) => n + p.expense, 0)),
  );
const settings = z.strictObject({
  autoRates: z.boolean().optional(),
  family: z
    .strictObject({
      group: id,
      self: id,
      revision: z.int().nonnegative(),
      reports: z.array(familyPacket).max(120),
      // Only local state links an opaque public item ID to a ledger entry.
      picks: z.array(z.strictObject({ id, tx: id, purpose, month })).max(3840)
        .refine((p) => new Set(p.map((x) => x.tx)).size === p.length &&
          new Set(p.map((x) => x.id)).size === p.length).optional(),
    })
    .optional(),
  members: z.array(z.strictObject({ id, name })).max(40).optional(),
  homeOrder: z.array(z.enum(sections)).max(sections.length).optional(),
  homeHidden: z.array(z.enum(sections)).max(sections.length).optional(),
  reserve: z.strictObject({ currency, amount }).optional(),
  currency,
  first: day,
  pay: day,
  portfolioWidget: z.boolean().optional(),
  trackingFrom: date.optional(),
  noPay: z.boolean().optional(),
  lang: z.enum(["sr", "en"]),
  theme: z.enum(["dark", "light", "system"]),
  locale: z.enum(["sr-RS", "en-US", "de-DE"]),
  format: z.enum(["sr-RS", "en-GB", "iso"]),
  rates: ratesSchema,
  provider: z.enum(["manual", "frankfurter"]).optional(),
});
const evidence = z.strictObject({
  available: z
    .strictObject({
      currency,
      amount: z.int().min(-99999999999999).max(99999999999999),
      reviewedDifference: z.int().optional(),
    })
    .optional(),
  id: note,
  key: note,
  source: note,
  time: z.int(),
  date,
  type: note,
  amount: amount.optional(),
  currency: currency.optional(),
  merchant: note,
  original: note,
  last: z
    .string()
    .regex(/^\d{4}$/)
    .optional(),
  ref: note.optional(),
  score: z.int().min(0).max(100),
  risk: z.boolean(),
  state: z.enum([
    "review",
    "unknown",
    "ignored",
    "duplicate",
    "automatic",
    "confirmed",
    "matched",
  ]),
  account: id.optional(),
  category: id.optional(),
  related: id.optional(),
  posted: id.optional(),
});
export type Evidence = z.infer<typeof evidence>;
const inbox = z.strictObject({
  events: z.array(evidence),
  mappings: z.array(z.strictObject({ source: note, last: note, account: id })),
  rules: z.array(z.strictObject({ alias: note, merchant: name, category: id })),
  auto: z.boolean(),
  autoAccount: z.boolean().optional(),
  threshold: z.int().min(80).max(100),
});
const baseSchema = z.strictObject({
  version: z.literal(2),
  inbox: inbox.optional(),
  positions: z
    .array(
      z.strictObject({
        date,
        currency,
        fx: fxSchema,
        assets: z.int().nonnegative(),
        debt: z.int().nonnegative(),
        lines: z.array(
          z.strictObject({
            name,
            currency,
            amount: z.int(),
            base: z.int(),
            source: z.enum(["ledger", "confirmed", "valuation"]),
          }),
        ),
      }),
    )
    .optional(),
  cards: z
    .array(
      z.strictObject({
        id,
        name,
        bank: name,
        last: z
          .string()
          .regex(/^\d{4}$/)
          .optional(),
        account: id,
        kind: z.enum(["credit", "debit", "virtual"]),
        network: name.optional(),
        limit: amount.optional(),
        cycle: day.optional(),
        due: date.optional(),
      }),
    )
    .optional(),
  accounts: z.array(account),
  assets: z.array(asset),
  rateHistory: z.array(fxSchema),
  settings,
  cats: z.array(cat),
  transactions: z.array(tx),
  rules: z.array(rule),
  goals: z.array(goal),
  budgets: z.array(budget),
});
export const legacySchema = baseSchema
  .omit({ accounts: true, assets: true, rateHistory: true })
  .extend({ version: z.literal(1) });
export const schema = baseSchema.superRefine((d, c) => {
  const fail = () =>
    c.addIssue({
      code: "custom",
      message: "Invalid data / Neispravni podaci",
    });
  const members = new Set(d.settings.members?.map((m) => m.id));
  if (d.settings.family && !members.has(d.settings.family.self)) fail();
  if (members.size !== (d.settings.members?.length || 0)) fail();
  for (const list of [d.accounts, d.transactions, d.rules])
    for (const x of list) if (x.member && !members.has(x.member)) fail();
  const cats = new Map(d.cats.map((a) => [a.id, a]));
  if (d.settings.rates.EUR !== 1000000) fail();
  for (const rows of [
    d.cats,
    d.transactions,
    d.rules,
    d.goals,
    d.budgets,
    d.accounts,
    d.assets,
  ])
    if (new Set(rows.map((x) => x.id)).size !== rows.length) fail();
  for (const a of d.cats)
    if (
      a.type === "move" ||
      (a.parent &&
        (cats.get(a.parent)?.parent !== null ||
          cats.get(a.parent)?.type !== a.type))
    )
      fail();
  for (const t of [...d.transactions, ...d.rules])
    if (
      t.type === "move"
        ? t.category !== null
        : !t.category || cats.get(t.category)?.type !== t.type
    )
      fail();
  for (const r of d.rules)
    if (
      (r.subscription && (r.type!=="out" || !r.account || r.active !== (r.subscription==="tracking") ||
        !(r.unit==="month" ? [1,3].includes(r.step) : (r.unit==="week" || r.unit==="year") && r.step===1))) ||
      (r.end && r.end < r.start) ||
      (r.next && (r.next < r.start || r.next <= r.last))
    )
      fail();
  const keys = new Set<string>();
  for (const b of d.budgets) {
    const key = b.month + b.category;
    if (keys.has(key) || (b.category && cats.get(b.category)?.type !== "out"))
      fail();
    keys.add(key);
  }
  const accounts = new Map(d.accounts.map((a) => [a.id, a]));
  if (
    d.positions &&
    new Set(d.positions.map((p) => p.date)).size !== d.positions.length
  )
    fail();
  for (const p of d.positions || [])
    if (
      p.assets !== p.lines.reduce((s, x) => s + Math.max(0, x.base), 0) ||
      p.debt !== p.lines.reduce((s, x) => s + Math.max(0, -x.base), 0)
    )
      fail();
  for (const card of d.cards || []) {
    const a = accounts.get(card.account);
    if (!a || (card.kind === "credit") !== (a.type === "credit")) fail();
  }
  const defaults = d.accounts.filter((a) => a.default);
  if (new Set(defaults.map((a) => a.currency)).size !== defaults.length) fail();
  for (const t of [...d.transactions, ...d.rules]) {
    if (
      t.cardId &&
      !d.cards?.some((c) => c.id === t.cardId && c.account === t.account)
    )
      fail();
    if (t.account && accounts.get(t.account)?.currency !== t.currency) fail();
    const on = "date" in t ? t.date : t.start;
    if (t.account && (accounts.get(t.account)?.opened || "") > on) fail();
    if (t.transfer && (accounts.get(t.transfer.to)?.opened || "") > on) fail();
    if (
      t.transfer &&
      (t.type !== "move" ||
        !t.account ||
        t.account === t.transfer.to ||
        !accounts.has(t.transfer.to))
    )
      fail();
    if (
      t.transfer &&
      accounts.get(t.transfer.to)?.currency === t.currency &&
      t.transfer.received !== t.amount
    )
      fail();
  }

  if (new Set(d.rateHistory.map((r) => r.date)).size !== d.rateHistory.length)
    fail();
  for (const a of d.assets) {
    if (
      a.account &&
      (accounts.get(a.account)?.currency !== a.currency ||
        accounts.get(a.account)!.opened > a.date)
    )
      fail();
    if (
      new Set(a.vals.map((v) => v.date)).size !== a.vals.length ||
      a.vals.some((v) => v.date < a.date)
    )
      fail();
    if (
      new Set(a.sales.map((v) => v.id)).size !== a.sales.length ||
      a.sales.some(
        (v) =>
          v.date < a.date ||
          (v.account &&
            (accounts.get(v.account)?.currency !== a.currency ||
              accounts.get(v.account)!.opened > v.date)),
      )
    )
      fail();
    if (
      a.sales.reduce((n, v) => n + BigInt(v.quantity), 0n) > BigInt(a.quantity)
    )
      fail();
  }
});
export type LegacyData = z.infer<typeof legacySchema>;
export type Account = z.infer<typeof account>;
export type Asset = z.infer<typeof asset>;
export type Fx = z.infer<typeof fxSchema>;
export type Classification = z.infer<typeof classification>;
export type Data = z.infer<typeof schema>;
export type Tx = Data["transactions"][number];
export type Cat = Data["cats"][number];
export type Rule = Data["rules"][number];
export type Goal = Data["goals"][number];
export type Budget = Data["budgets"][number];
export type Settings = Data["settings"];
export const uid = () => {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 15) | 64;
  bytes[8] = (bytes[8] & 63) | 128;
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join(
    "",
  );
  return [
    hex.slice(0, 8),
    hex.slice(8, 12),
    hex.slice(12, 16),
    hex.slice(16, 20),
    hex.slice(20),
  ].join("-");
};
export const palette = [
  "#a59afa",
  "#48d7b0",
  "#65afff",
  "#fa8796",
  "#f4bb66",
  "#ef92d2",
  "#66d3e1",
  "#c6d97d",
];
export function initial(): Data {
  const cats: Cat[] = [];
  function add(
    type: "in" | "out",
    name: string,
    icon: string,
    parent: string | null = null,
    color = palette[cats.length % 8],
  ) {
    const a = {
      id: uid(),
      name,
      type,
      parent,
      color,
      icon,
      archived: false,
      order: cats.length,
    };
    cats.push(a);
    return a;
  }
  "Plata,Bonus,Frilens,Dodatni posao,Investicije,Izdavanje nekretnine,Pokloni,Povraćaj novca,Ostali prihodi"
    .split(",")
    .forEach((x) => add("in", x, "↙"));
  [
    `🍎 Hrana:Supermarket,Namirnice,Restorani,Kafa,Dostava hrane`,
    "🏠 Stanovanje:Kirija,Stambeni kredit,Održavanje,Struja,Voda,Grejanje,Internet,Mobilni telefon",
    "🚗 Prevoz:Gorivo,Javni prevoz,Taksi,Održavanje vozila,Parking,Registracija,Osiguranje",
    "➕ Zdravlje:Lekar,Apoteka,Stomatolog,Pregledi,Ostali zdravstveni troškovi",
    "👕 Lično:Odeća,Obuća,Kozmetika,Frizer,Lična nega",
    "🎬 Zabava:Bioskop,Koncerti,Događaji,Igre,Hobiji",
    "📺 Pretplate:Netflix,Spotify,YouTube,Softver,Cloud usluge,Ostale pretplate",
    "✈ Putovanja:Smeštaj,Letovi,Gorivo,Restorani,Aktivnosti",
    "🏦 Obaveze:Krediti,Kreditne kartice,Bankarske naknade,Kamata,Ostale obaveze",
    "📈 Investicije:Akcije,ETF,Obveznice,Zlato,Srebro,Kriptovalute,Ostale investicije",
    "💰 Štednja:Fond za hitne slučajeve,Dugoročna štednja,Kratkoročna štednja",
    "🎁 Pokloni",
    "♡ Donacije",
    "🎓 Obrazovanje",
    "💻 Tehnologija",
    "🪑 Oprema za dom",
    "⚡ Nepredviđeni troškovi",
    "• Ostalo",
  ].forEach((s, i) => {
    const [root, children] = s.split(":"),
      [icon, ...words] = root.split(" ");
    const a = add("out", words.join(" "), icon, null, palette[i % 8]);
    children?.split(",").forEach((n) => add("out", n, icon, a.id, a.color));
  });
  return {
    version: 2,
    accounts: [],
    assets: [],
    rateHistory: [],
    cats,
    transactions: [],
    budgets: [],
    goals: [],
    rules: [],
    settings: {
      currency: "EUR",
      lang: "sr",
      locale: "sr-RS",
      format: "sr-RS",
      theme: "dark",
      first: 1,
      pay: 1,
      noPay: true,
      rates: { EUR: 1000000, RSD: 0, USD: 0, GBP: 0, CHF: 0 },
    },
  };
}
