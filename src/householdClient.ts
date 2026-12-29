// This module intentionally has no dependency on the personal ledger or native transport.
export type Unit = "RSD" | "EUR" | "USD" | "CHF" | "GBP";
export type Role = "owner" | "editor" | "viewer";
export type Member = { member: string; device: string; role: Role };
export type Shared =
  | { kind: "account"; label: string; currency: Unit }
  | {
      kind: "in" | "out" | "budget";
      account: string;
      amount: number;
      date: string;
    };
type Write = { op: string; id: string; base: number; box: string };
type Draft = { write: Write; value: Shared; conflict: boolean };
type Versioned = { rev: number; value: Shared };
export type Book = {
  version: string;
  origin: string;
  key: string;
  token: string;
  enrollment?: { action: "join" | "create"; proof: string };
  device: string;
  members: Member[];
  since: number;
  head: number;
  records: Record<string, Versioned>;
  drafts: Draft[];
  checked?: number;
};
type Page = {
  ok: true;
  head: number;
  result: "read" | "accepted" | "conflict";
  device: string;
  members: Member[];
  changes: { id: string; seq: number; rev: number; box: string }[];
};

const bytes = new TextEncoder();
const hex = (value: Uint8Array) =>
  Array.from(value, (x) => x.toString(16).padStart(2, "0")).join("");
function check(ok: unknown): asserts ok {
  if (!ok) throw Error("invalid");
}
function decode(value: string) {
  check(typeof value === "string" && /^([0-9a-f]{2})+$/.test(value));
  return Uint8Array.from(value.match(/../g)!, (x) => parseInt(x, 16));
}
function uuid(value: string) {
  check(
    typeof value === "string" &&
      /^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(value),
  );
}
const hash = async (value: string) =>
  hex(
    new Uint8Array(await crypto.subtle.digest("SHA-256", bytes.encode(value))),
  );
export const secret = () => hex(crypto.getRandomValues(new Uint8Array(32)));
export const self = (b: Book) => b.members.find((x) => x.device === b.device);
export const invitationProof = (origin: string, code: string) =>
  hash(["household-v1", origin, code].join("/"));

export async function enroll(
  host: string,
  action: "create" | "join",
  code: string,
): Promise<Book> {
  const origin = new URL(host).origin;
  check(
    /^https:\/\/([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?[.])+[a-z]{2,63}$/.test(
      origin,
    ),
  );
  check(
    !/[.](localhost|local|internal|onion|arpa)$/.test(origin) &&
      host.replace(/\/$/, "") === origin,
  );
  check(
    action === "create"
      ? /^[0-9a-f]{64}$/.test(code)
      : /^[0-9a-f]{128}$/.test(code),
  );
  const key = action === "create" ? secret() : code.slice(64);
  const proof =
    action === "create" ? code : await invitationProof(origin, code);
  return {
    version: "",
    origin,
    key,
    token: secret(),
    enrollment: { action, proof },
    device: "",
    members: [],
    since: 0,
    head: 0,
    records: {},
    drafts: [],
  };
}

// A local ID never leaves the phone. Re-selecting one transaction targets the same record.
export async function sharedId(
  b: Book,
  domain: "budget" | "copy",
  local: string,
) {
  const h = await hash(JSON.stringify([b.key, domain, local]));
  return [
    h.slice(0, 8),
    h.slice(8, 12),
    h.slice(12, 16),
    h.slice(16, 20),
    h.slice(20, 32),
  ].join("-");
}

function validate(value: Shared) {
  if (value.kind === "account") {
    check(Object.keys(value).sort().join() === "currency,kind,label");
    check(
      typeof value.label === "string" &&
        value.label.trim() &&
        value.label.length <= 40,
    );
    check(["RSD", "EUR", "USD", "CHF", "GBP"].includes(value.currency));
  } else {
    check(Object.keys(value).sort().join() === "account,amount,date,kind");
    check(["in", "out", "budget"].includes(value.kind));
    uuid(value.account);
    check(
      Number.isSafeInteger(value.amount) &&
        value.amount > 0 &&
        value.amount <= 99999999999999,
    );
    check(
      typeof value.date === "string" &&
        /^[1-9]\d{3}-\d\d-\d\d$/.test(value.date),
    );
    check(new Date(value.date).toISOString().slice(0, 10) === value.date);
    if (value.kind === "budget") check(value.date.endsWith("-01"));
  }
}

export function copyEntry(
  tx: { type: string; date: string; amount: number; currency: Unit },
  account: string,
  currency: Unit,
): Shared {
  check((tx.type === "in" || tx.type === "out") && tx.currency === currency);
  return { kind: tx.type, date: tx.date, amount: tx.amount, account };
}

function cipherKey(b: Book) {
  return crypto.subtle.importKey("raw", decode(b.key), "AES-GCM", false, [
    "encrypt",
    "decrypt",
  ]);
}
function params(id: string, rev: number, iv: Uint8Array<ArrayBuffer>) {
  return {
    name: "AES-GCM",
    iv,
    additionalData: bytes.encode("household-v1/" + id + "/" + rev),
  };
}

export async function queue(
  b: Book,
  id: string,
  value: Shared,
  resolve = false,
): Promise<Book> {
  uuid(id);
  validate(value);
  const role = self(b)?.role;
  check(role === "editor" || role === "owner");
  const old = b.drafts.find((x) => x.write.id === id);
  check(!old || (resolve && old.conflict));
  const current = b.records[id];
  check(!current || current.value.kind === value.kind);
  if (value.kind !== "account")
    check(view(b)[value.account]?.kind === "account");
  const base = current?.rev || 0;
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const encrypted = await crypto.subtle.encrypt(
    params(id, base + 1, iv),
    await cipherKey(b),
    bytes.encode(JSON.stringify(value)),
  );
  const box = hex(iv) + hex(new Uint8Array(encrypted));
  const write = { op: crypto.randomUUID(), id, base, box };
  return {
    ...b,
    drafts: [
      ...b.drafts.filter((x) => x !== old),
      { write, value, conflict: false },
    ],
  };
}

export function view(b: Book): Record<string, Shared> {
  const rows: Record<string, Shared> = {};
  for (const [id, item] of Object.entries(b.records)) rows[id] = item.value;
  for (const draft of b.drafts)
    if (!draft.conflict) rows[draft.write.id] = draft.value;
  return rows;
}
export const next = (b: Book) => b.drafts.find((x) => !x.conflict);
export function requestFor(b: Book) {
  return {
    token: b.token,
    ...(b.enrollment || {
      action: "sync",
      since: b.since,
      write: next(b)?.write || null,
    }),
  };
}

// Called only on the exact state from which the request was sent. Native CAS prevents
// late replies overwriting local writes, including a disconnect or a new enrollment.
export async function receive(b: Book, reply: unknown): Promise<Book> {
  const p = reply as Page;
  check(p.ok === true);
  if (b.enrollment) return { ...b, enrollment: undefined };
  const sent = next(b);
  check(
    sent
      ? p.result === "accepted" || p.result === "conflict"
      : p.result === "read",
  );
  check(Number.isSafeInteger(p.head) && p.head >= b.head);
  uuid(p.device);
  check(!b.device || b.device === p.device);
  for (const x of p.members) {
    uuid(x.member);
    uuid(x.device);
    check(["owner", "editor", "viewer"].includes(x.role));
  }
  check(p.members.some((x) => x.device === p.device));
  const records = { ...b.records };
  const key = await cipherKey(b);
  let since = b.since;
  check(Array.isArray(p.changes) && p.changes.length <= 64);
  for (const change of p.changes) {
    const { id, seq, rev, box } = change;
    uuid(id);
    check(
      seq === ++since &&
        rev === (records[id]?.rev || 0) + 1 &&
        box.length <= 4096,
    );
    const data = decode(box);
    const plain = await crypto.subtle.decrypt(
      params(id, rev, data.slice(0, 12)),
      key,
      data.slice(12),
    );
    const value: Shared = JSON.parse(
      new TextDecoder("utf-8", { fatal: true }).decode(plain),
    );
    validate(value);
    check(!records[id] || records[id].value.kind === value.kind);
    records[id] = { rev, value };
  }
  check(since <= p.head && (since === p.head || p.changes.length > 0));
  let drafts = b.drafts;
  if (sent && (records[sent.write.id]?.rev || 0) > sent.write.base) {
    drafts =
      p.result === "accepted"
        ? drafts.filter((x) => x !== sent)
        : drafts.map((x) => (x === sent ? { ...x, conflict: true } : x));
  } else check(!sent || since < p.head);
  return {
    ...b,
    members: p.members,
    device: p.device,
    since,
    head: p.head,
    records,
    drafts,
    checked: since === p.head ? Date.now() : b.checked,
  };
}
