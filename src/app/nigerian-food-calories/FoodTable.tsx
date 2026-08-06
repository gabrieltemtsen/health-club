"use client";

import { useMemo, useState } from "react";
import { inputClass } from "@/components/ui";

export interface Row {
  name: string;
  unit: string;
  kcal: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  group: string;
}

type SortKey = "name" | "kcal" | "proteinG";

const GROUPS = [
  "All",
  "Protein",
  "Swallows & starches",
  "Soups & vegetables",
  "Snacks, fruit & drinks",
];

export default function FoodTable({ rows }: { rows: Row[] }) {
  const [query, setQuery] = useState("");
  const [group, setGroup] = useState("All");
  const [sort, setSort] = useState<SortKey>("kcal");
  const [asc, setAsc] = useState(false);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const out = rows.filter(
      (r) =>
        (group === "All" || r.group === group) &&
        (!q || r.name.toLowerCase().includes(q))
    );
    out.sort((a, b) => {
      const cmp =
        sort === "name"
          ? a.name.localeCompare(b.name)
          : a[sort] - b[sort];
      return asc ? cmp : -cmp;
    });
    return out;
  }, [rows, query, group, sort, asc]);

  function toggle(key: SortKey) {
    if (sort === key) setAsc((v) => !v);
    else {
      setSort(key);
      setAsc(key === "name");
    }
  }

  const arrow = (key: SortKey) =>
    sort === key ? (asc ? " ↑" : " ↓") : "";

  return (
    <div>
      <div className="flex flex-wrap gap-3">
        <input
          className={`${inputClass} max-w-xs flex-1 py-2.5`}
          placeholder="Search — jollof, eba, titus…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          aria-label="Search foods"
        />
        <select
          value={group}
          onChange={(e) => setGroup(e.target.value)}
          className="rounded-xl border-2 border-[var(--color-rule)] bg-white px-3 py-2.5 text-sm focus:border-[var(--color-green)] focus:outline-none"
          aria-label="Filter by category"
        >
          {GROUPS.map((g) => (
            <option key={g} value={g}>
              {g}
            </option>
          ))}
        </select>
      </div>

      <p className="mt-3 text-sm text-[var(--color-muted)]">
        {filtered.length} food{filtered.length === 1 ? "" : "s"}
        {query ? ` matching “${query}”` : ""}
      </p>

      <div className="-mx-5 mt-4 overflow-x-auto px-5 sm:mx-0 sm:px-0">
        <table className="w-full min-w-[620px] border-collapse text-sm">
          <caption className="sr-only">
            Calories and macronutrients in common Nigerian foods, per standard
            portion
          </caption>
          <thead>
            <tr className="border-b-2 border-[var(--color-rule)] text-left">
              <th scope="col" className="pb-2.5 pr-3">
                <button
                  onClick={() => toggle("name")}
                  className="text-xs font-bold uppercase tracking-wide text-[var(--color-muted)] hover:text-[var(--color-ink)]"
                >
                  Food{arrow("name")}
                </button>
              </th>
              <th scope="col" className="pb-2.5 pr-3 text-xs font-bold uppercase tracking-wide text-[var(--color-muted)]">
                Portion
              </th>
              <th scope="col" className="pb-2.5 pr-3 text-right">
                <button
                  onClick={() => toggle("kcal")}
                  className="text-xs font-bold uppercase tracking-wide text-[var(--color-muted)] hover:text-[var(--color-ink)]"
                >
                  Calories{arrow("kcal")}
                </button>
              </th>
              <th scope="col" className="pb-2.5 pr-3 text-right">
                <button
                  onClick={() => toggle("proteinG")}
                  className="text-xs font-bold uppercase tracking-wide text-[var(--color-muted)] hover:text-[var(--color-ink)]"
                >
                  Protein{arrow("proteinG")}
                </button>
              </th>
              <th scope="col" className="pb-2.5 pr-3 text-right text-xs font-bold uppercase tracking-wide text-[var(--color-muted)]">
                Carbs
              </th>
              <th scope="col" className="pb-2.5 text-right text-xs font-bold uppercase tracking-wide text-[var(--color-muted)]">
                Fat
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--color-rule)]">
            {filtered.map((r) => (
              <tr key={r.name} className="hover:bg-[var(--color-wash)]/50">
                <th scope="row" className="py-2.5 pr-3 text-left font-medium text-[var(--color-ink)]">
                  {r.name}
                </th>
                <td className="py-2.5 pr-3 text-[var(--color-muted)]">{r.unit}</td>
                <td className="py-2.5 pr-3 text-right font-semibold text-[var(--color-green)]">
                  {r.kcal}
                </td>
                <td className="py-2.5 pr-3 text-right">{r.proteinG} g</td>
                <td className="py-2.5 pr-3 text-right text-[var(--color-muted)]">
                  {r.carbsG} g
                </td>
                <td className="py-2.5 text-right text-[var(--color-muted)]">
                  {r.fatG} g
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {filtered.length === 0 && (
        <p className="mt-6 rounded-xl bg-[var(--color-wash)] px-4 py-3 text-sm">
          Nothing matches that. Try a shorter search — &ldquo;rice&rdquo; rather than
          &ldquo;fried rice with chicken&rdquo;.
        </p>
      )}
    </div>
  );
}
