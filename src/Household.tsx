import { HouseholdRemote } from "./HouseholdRemote";
import { FamilySync } from "./FamilySync";
import { useState } from "react";
import { uid } from "./model";
import { rows, today, totals } from "./finance";
import { owner } from "./planning";
import { useApp } from "./ui";

export function MemberField({ value }: { value?: string }) {
  const { s, l } = useApp();
  return s.members?.length ? (
    <label>
      {l("Član porodice", "Family member")}
      <select name="member" defaultValue={value || ""}>
        <option value="">{l("Prema računu", "Use account assignment")}</option>
        {s.members.map((x) => (
          <option key={x.id} value={x.id}>
            {x.name}
          </option>
        ))}
      </select>
    </label>
  ) : null;
}

export function Household() {
  const { d, s, m, l, money, save } = useApp(),
    members = s.members || [];
  const [name, setName] = useState(""),
    [edit, setEdit] = useState(""),
    [error, setError] = useState("");
  const entries = members.length
    ? rows(d, m).filter((t) => t.date <= today())
    : [];
  return (
    <details className="household">
      <summary>{l("Porodični budžet", "Family budget")}</summary>
      <HouseholdRemote />
      <p>
        {l(
          "Jedna zajednička evidencija na ovom telefonu. Svi koji otključaju Monetru vide sve stavke. Postojeća razmena zbirnih iznosa i izabranih troškova ostaje odvojena.",
          "One shared ledger on this phone. Anyone who unlocks Monetra sees all entries. Existing exchange of totals and selected expenses remains separate.",
        )}
      </p>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          const label = name.trim();
          if (
            !label ||
            members.some(
              (x) =>
                x.id !== edit && x.name.toLowerCase() === label.toLowerCase(),
            )
          )
            return setError(
              l("Unesi jedinstveno ime.", "Enter a unique name."),
            );
          if (
            await save((data) => {
              const list = (data.settings.members ??= []);
              if (edit) list.find((x) => x.id === edit)!.name = label;
              else list.push({ id: uid(), name: label });
            }, setError)
          ) {
            setName("");
            setEdit("");
            setError("");
          }
        }}
      >
        <input
          maxLength={80}
          required
          name="person"
          placeholder={l("Ime člana", "Member name")}
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
        <button disabled={!edit && members.length >= 40}>
          {edit
            ? l("Sačuvaj ime", "Save name")
            : l("Dodaj člana", "Add member")}
        </button>
        {edit && (
          <button
            type="button"
            onClick={() => {
              setEdit("");
              setName("");
            }}
          >
            {l("Odustani", "Cancel")}
          </button>
        )}
        {error && <p role="alert">{error}</p>}
      </form>
      {members.length > 0 && (
        <>
          <FamilySync />
          <h3>
            {l("Prihodi i rashodi", "Income and expenses")} · {m}
          </h3>
          {[...members, { id: "shared", name: l("Zajedničko", "Shared") }].map(
            (x) => {
              const sum = totals(
                s,
                entries.filter((t) => owner(d, t) === x.id),
              );
              return (
                <div key={x.id}>
                  <strong>{x.name}</strong>
                  {x.id !== "shared" && (
                    <button
                      onClick={() => {
                        setEdit(x.id);
                        setName(x.name);
                      }}
                    >
                      {l("Preimenuj", "Rename")}
                    </button>
                  )}
                  <p>
                    {l("Prihodi", "Income")} {money(sum.income)} ·{" "}
                    {l("Rashodi", "Expenses")} {money(sum.expense)}
                  </p>
                </div>
              );
            },
          )}
          <p>
            {l(
              "Izbor člana za račun važi za sve ranije i buduće stavke bez ručno izabranog člana. Prenosi se ne sabiraju.",
              "Account assignment applies to past and future entries unless a member was manually selected. Transfers are excluded.",
            )}
          </p>
          {d.accounts
            .filter((a) => !a.archived)
            .map((a) => (
              <label key={a.id}>
                {a.name} · {a.currency}
                <select
                  value={a.member || ""}
                  onChange={(e) => {
                    const value = e.target.value;
                    void save((data) => {
                      data.accounts.find((x) => x.id === a.id)!.member =
                        value || undefined;
                    });
                  }}
                >
                  <option value="">{l("Zajedničko", "Shared")}</option>
                  {members.map((x) => (
                    <option key={x.id} value={x.id}>
                      {x.name}
                    </option>
                  ))}
                </select>
              </label>
            ))}
        </>
      )}
    </details>
  );
}
