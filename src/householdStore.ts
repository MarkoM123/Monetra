import { uid } from "./model";
import { type Book, next, receive, requestFor } from "./householdClient";

declare global {
  interface Window {
    HouseholdBridge?: {
      read(): string | null;
      authorize(id: string, origin: string, lang: string): boolean;
      replace(expected: string, next: string): boolean;
      start(id: string, origin: string, data: string): boolean;
      poll(id: string): string | null;
    };
  }
}

const changed = "household-updated";
let busy = false,
  status = "",
  generation = 0;
export function notify(message: string) {
  status = message;
  window.dispatchEvent(new Event(changed));
}
export function listen(fn: () => void) {
  window.addEventListener(changed, fn);
  return () => window.removeEventListener(changed, fn);
}
export function snapshot() {
  try {
    return { book: read(), busy, status };
  } catch {
    return { book: null, busy, status: "storage" };
  }
}
function read(): Book | null {
  const raw = window.HouseholdBridge!.read();
  if (raw === null) throw Error("storage");
  return raw ? JSON.parse(raw) : null;
}
function visible() {
  return (
    !document.hidden &&
    !!document.querySelector("[data-ledger]:not([hidden]):not([inert])")
  );
}
function commit(book: Book) {
  if (
    !visible() ||
    !window.HouseholdBridge!.replace(
      book.version,
      JSON.stringify({ ...book, version: uid() }),
    )
  )
    throw Error("storage");
}

export function disconnect(book: Book) {
  if (!visible() || !window.HouseholdBridge!.replace(book.version, ""))
    return notify("storage");
  ++generation;
  notify("");
}

export async function saveShared(
  update: () => Promise<Book>,
  language?: string,
) {
  const session = generation;
  try {
    const book = await update();
    if (!visible() || session !== generation) return;
    if (book.enrollment) {
      const bridge = window.HouseholdBridge!,
        id = uid();
      if (!bridge.authorize(id, book.origin, language || "en"))
        throw Error("invalid");
      const decision = await waitForReply(id, 120000);
      if (decision !== "yes" || !visible() || session !== generation)
        return false;
    }
    commit(book);
    notify("");
    void sync();
  } catch (e) {
    notify(
      e instanceof Error && e.message === "storage" ? "storage" : "invalid",
    );
    return false;
  }
  return true;
}

async function waitForReply(id: string, timeout: number) {
  const bridge = window.HouseholdBridge!,
    start = Date.now();
  while (Date.now() - start < timeout) {
    await new Promise((done) => setTimeout(done, 150));
    const reply = bridge.poll(id);
    if (reply === null) continue;
    if (!reply) break;
    return reply;
  }
  throw Error("offline");
}

async function post(origin: string, data: unknown) {
  const bridge = window.HouseholdBridge!,
    id = uid();
  if (!bridge.start(id, origin, JSON.stringify(data))) throw Error("offline");
  const parsed = JSON.parse(await waitForReply(id, 45000));
  if (parsed.ok !== true)
    throw Error(parsed.error === "denied" ? "denied" : "service");
  return parsed;
}

function failure(error: unknown) {
  const code = error instanceof Error ? error.message : "";
  notify(["denied", "offline", "storage"].includes(code) ? code : "service");
}

export async function manage(b: Book, action: string, fields: object = {}) {
  if (busy || !visible()) return false;
  const session = generation;
  busy = true;
  notify("");
  try {
    if (read()?.version !== b.version) throw Error("storage");
    await post(b.origin, { token: b.token, action, ...fields });
    return session === generation && visible() && read()?.token === b.token;
  } catch (error) {
    failure(error);
    return false;
  } finally {
    busy = false;
    notify(status);
    if (!status) void sync();
  }
}

export async function sync() {
  if (busy || !visible() || !window.HouseholdBridge) return;
  const session = generation;
  let repeat = false;
  busy = true;
  try {
    let book = read();
    if (!book) return;
    notify("");
    for (let i = 0; i < 8; i++) {
      if (session !== generation || !visible()) return;
      const reply = await post(book.origin, requestFor(book));
      const applied = await receive(book, reply);
      if (session !== generation || !visible()) return;
      // Local writes can finish while the request is in flight. Resend their
      // durable operation IDs rather than replacing the newer snapshot.
      const latest = read();
      if (!latest || latest.token !== book.token) return;
      if (latest.version === book.version) {
        commit(applied);
        if (
          !book.enrollment &&
          applied.since === applied.head &&
          !next(applied)
        )
          return;
      }
      const current = read();
      if (!current) return;
      book = current;
    }
    repeat = true;
  } catch (error) {
    if (session === generation) failure(error);
  } finally {
    busy = false;
    notify(status);
    if (repeat) setTimeout(sync, 1000);
  }
}

export function startAgent() {
  if (!window.HouseholdBridge) return;
  const suspend = () => {
    ++generation;
  };
  const check = () => {
    if (status !== "denied") void sync();
  };
  const resume = () => {
    setTimeout(check, 500);
  };
  const timer = setInterval(check, 60000);
  const initial = setTimeout(check, 2000);
  window.addEventListener("monetra-lock", suspend);
  window.addEventListener("monetra-background", suspend);
  window.addEventListener("monetra-resume", resume);
  window.addEventListener("online", resume);
  const gate = document.querySelector("[data-ledger]");
  const observer = new MutationObserver(resume);
  if (gate)
    observer.observe(gate, { attributes: true, attributeFilter: ["inert"] });
  return () => {
    suspend();
    observer.disconnect();
    clearTimeout(initial);
    clearInterval(timer);
    window.removeEventListener("monetra-lock", suspend);
    window.removeEventListener("monetra-background", suspend);
    window.removeEventListener("monetra-resume", resume);
    window.removeEventListener("online", resume);
  };
}
