import { z } from "zod";
export const currencies = ["EUR", "RSD", "USD", "CHF", "GBP"] as const;
const currency = z.enum(currencies),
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
const item = {
  id,
  type: kind,
  amount,
  currency,
  category: id.nullable(),
  description: note,
  notes: note,
  tags: note,
  method: z.int().min(0).max(4),
};
const tx = z.strictObject({
  ...item,
  date,
  auto: id.nullable(),
  created: z.int(),
});
const rule = z.strictObject({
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
const settings = z.strictObject({
  currency,
  first: day,
  pay: day,
  lang: z.enum(["sr", "en"]),
  theme: z.enum(["dark", "light", "system"]),
  locale: z.enum(["sr-RS", "en-US", "de-DE"]),
  format: z.enum(["sr-RS", "en-GB", "iso"]),
  rates: z.record(currency, z.int().min(0).max(100000000000)),
});
export const schema = z
  .strictObject({
    version: z.literal(1),
    settings,
    cats: z.array(cat),
    transactions: z.array(tx),
    rules: z.array(rule),
    goals: z.array(goal),
    budgets: z.array(budget),
  })
  .superRefine((d, c) => {
    const fail = () =>
      c.addIssue({
        code: "custom",
        message: "Invalid data / Neispravni podaci",
      });
    const cats = new Map(d.cats.map((a) => [a.id, a]));
    if (
      d.settings.rates.EUR !== 1000000 ||
      !d.settings.rates[d.settings.currency]
    )
      fail();
    for (const rows of [d.cats, d.transactions, d.rules, d.goals, d.budgets])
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
        (t.type === "move"
          ? t.category !== null
          : !t.category || cats.get(t.category)?.type !== t.type) ||
        !d.settings.rates[t.currency]
      )
        fail();
    for (const r of d.rules)
      if (
        (r.end && r.end < r.start) ||
        (r.next && (r.next < r.start || r.next <= r.last))
      )
        fail();
    const keys = new Set<string>();
    for (const b of d.budgets) {
      const key = b.month + b.category;
      if (
        keys.has(key) ||
        !d.settings.rates[b.currency] ||
        (b.category && cats.get(b.category)?.type !== "out")
      )
        fail();
      keys.add(key);
    }
    for (const g of d.goals) if (!d.settings.rates[g.currency]) fail();
  });
export type Data = z.infer<typeof schema>;
export type Tx = Data["transactions"][number];
export type Cat = Data["cats"][number];
export type Rule = Data["rules"][number];
export type Goal = Data["goals"][number];
export type Budget = Data["budgets"][number];
export type Settings = Data["settings"];
export const uid = () => crypto.randomUUID();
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
    version: 1,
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
      rates: { EUR: 1000000, RSD: 0, USD: 0, GBP: 0, CHF: 0 },
    },
  };
}
