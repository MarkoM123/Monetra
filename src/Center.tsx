import { useState } from "react";
import { Trash2, CheckCheck } from "lucide-react";
import { relativeDay, useApp, Transactions } from "./ui";
import type { notices } from "./experience";
export function Center({
  focus,
  items,
  flags,
  mark,
  retain,
}: {
  focus?: string;
  items: ReturnType<typeof notices>;
  flags: Record<string, number>;
  mark: (ids: string[], n: number) => void;
  retain: (days: number) => void;
}) {
  const { go, l, money } = useApp(),
    [group, set] = useState(0),
    [limit, more] = useState(30);
  const list = items.filter((x) => !group || x.group === group);
  const visible = Math.max(limit, list.findIndex(x => x.id === focus) + 1);
  const labels = {
    received:l("Primljeno","Received"), awaiting:l("Čeka potvrdu","Awaiting confirmation"),
    posted:l("Proknjiženo","Posted"), failed:l("Neuspešno","Failed"), resolved:l("Rešeno","Resolved"),
  };
  const day = (n: number) =>
    n
      ? relativeDay(n, l) || new Date(n).toLocaleDateString(l("sr-Latn-RS", "en"), {
          day: "numeric",
          month: "long",
          year: "numeric",
        })
      : l("Aktuelno", "Active");
  return (
    <section>
      <h2>{l("Obaveštenja", "Notifications")}</h2>
      <div className="pair">
        {[
          l("Sve", "All"),
          l("Transakcije", "Activity"),
          l("Upozorenja", "Alerts"),
          l("Sistem", "System"),
        ].map((v, i) => (
          <button
            key={v}
            className={i === group ? "active" : ""}
            onClick={() => {
              set(i);
              more(30);
            }}
          >
            {v}
          </button>
        ))}
      </div>
      <button
        disabled={!items.some((x) => !flags[x.id])}
        onClick={() =>
          mark(
            items.map((x) => x.id),
            1,
          )
        }
      >
        <CheckCheck />
        {l("Označi sve kao pročitano", "Mark all as read")}
      </button>
      {!list.length && <p>{l("Nema obaveštenja", "No notifications")}</p>}
      {list.slice(0, visible).map((x, i) => (
        <div key={x.id} id={"notice-" + x.id} tabIndex={-1}>
          {(!i || day(x.time) !== day(list[i - 1].time)) && (
            <h3>{day(x.time)}</h3>
          )}
          <div className="news" data-new={!flags[x.id]}>
            <div onClickCapture={() => mark([x.id], 1)}>
              {x.tx ? (
                <Transactions list={[x.tx]} />
              ) : !x.target ? (
                <button onClick={() => mark([x.id], 1)}>{x.title}</button>
              ) : (
                <button
                  onClick={() =>
                    go(x.target, { account: x.account, receipt: x.receipt, focus: x.focus })
                  }
                >
                  {x.title}{" "}
                  {x.value !== undefined && x.currency
                    ? money(x.value, x.currency)
                    : ""}
                </button>
              )}
              {x.status && <small>{labels[x.status]}</small>}
              {x.time > 0 && (
                <small>
                  {new Date(x.time).toLocaleTimeString(l("sr-Latn-RS", "en"), {
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                </small>
              )}
            </div>
            <button
              aria-label={l("Obriši obaveštenje", "Delete notification")}
              onClick={() => mark([x.id], 2)}
            >
              <Trash2 size={17} />
            </button>
          </div>
        </div>
      ))}
      {list.length > visible && (
        <button onClick={() => more(visible + 30)}>{l("Još", "More")}</button>
      )}
      <label>
        {l(
          "Istorija prometa i sistema (dani)",
          "Activity and service history (days)",
        )}
        <select
          defaultValue={localStorage.noticeDays || 30}
          onChange={(e) => retain(+e.target.value)}
        >
          {[7, 30, 90, 365].map((n) => (
            <option key={n}>{n}</option>
          ))}
        </select>
      </label>
      <button
        disabled={!items.length}
        onClick={() =>
          confirm(
            l(
              "Obriši obaveštenja? Transakcije ostaju.",
              "Clear notices? Transactions are kept.",
            ),
          ) &&
          mark(
            items.map((x) => x.id),
            2,
          )
        }
      >
        {l("Obriši istoriju", "Clear history")}
      </button>
    </section>
  );
}
