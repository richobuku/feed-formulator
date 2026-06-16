import { useEffect, useMemo, useState } from "react";
import { API_BASE_URL } from "../config.js";

const COLUMNS = [
  { key: "name", label: "Ingredient", numeric: false },
  { key: "category", label: "Category", numeric: false },
  { key: "me_kcal", label: "ME (kcal/kg)", numeric: true },
  { key: "cp", label: "Crude Protein %", numeric: true },
  { key: "cf", label: "Crude Fibre %", numeric: true },
  { key: "fat", label: "Fat %", numeric: true },
  { key: "ca", label: "Calcium %", numeric: true },
  { key: "p", label: "Avail. Phosphorus %", numeric: true },
  { key: "lysine", label: "Lysine %", numeric: true },
  { key: "methionine", label: "Methionine %", numeric: true },
  { key: "price", label: "Price (UGX/kg)", numeric: true },
];

export default function Ingredients() {
  const [ingredients, setIngredients] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [sort, setSort] = useState({ key: "category", dir: "asc" });
  const [category, setCategory] = useState("All");

  useEffect(() => {
    fetch(`${API_BASE_URL}/ingredients`)
      .then((res) => res.json())
      .then(setIngredients)
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, []);

  const categories = useMemo(() => {
    const set = new Set(ingredients.map((i) => i.category));
    return ["All", ...Array.from(set).sort()];
  }, [ingredients]);

  const rows = useMemo(() => {
    let filtered = ingredients;
    if (category !== "All") {
      filtered = filtered.filter((i) => i.category === category);
    }
    const sorted = [...filtered].sort((a, b) => {
      const av = a[sort.key];
      const bv = b[sort.key];
      let cmp;
      if (typeof av === "string") {
        cmp = av.localeCompare(bv);
      } else {
        cmp = (av ?? 0) - (bv ?? 0);
      }
      return sort.dir === "asc" ? cmp : -cmp;
    });
    return sorted;
  }, [ingredients, sort, category]);

  function toggleSort(key) {
    setSort((prev) =>
      prev.key === key ? { key, dir: prev.dir === "asc" ? "desc" : "asc" } : { key, dir: "asc" }
    );
  }

  if (loading) return <p className="text-stone-500">Loading ingredients...</p>;
  if (error) return <p className="text-red-600">Failed to load ingredients: {error}</p>;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <h1 className="text-xl font-bold text-green-800">Ingredient Comparison</h1>
        <select
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          className="border border-stone-300 rounded-md px-2 py-1 text-sm bg-white"
        >
          {categories.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
      </div>
      <p className="text-sm text-stone-600">
        Values are per kg as-fed, based on standard feed composition references. Click a
        column header to sort. Adjust prices to match your local market on the formulation
        page.
      </p>
      <p className="text-xs text-stone-400 sm:hidden">← Swipe to see all columns</p>
      <div className="overflow-x-auto -mx-4 sm:mx-0 bg-white rounded-none sm:rounded-xl border-y sm:border border-stone-200">
        <table className="min-w-full text-sm">
          <thead>
            <tr className="bg-green-50 text-green-900">
              {COLUMNS.map((col) => (
                <th
                  key={col.key}
                  onClick={() => toggleSort(col.key)}
                  className={`px-3 py-2 text-left font-semibold cursor-pointer whitespace-nowrap select-none ${
                    col.numeric ? "text-right" : "text-left"
                  }`}
                >
                  {col.label}
                  {sort.key === col.key ? (sort.dir === "asc" ? " ▲" : " ▼") : ""}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((ing) => (
              <tr key={ing.id} className="border-t border-stone-100 hover:bg-stone-50">
                {COLUMNS.map((col) => (
                  <td
                    key={col.key}
                    className={`px-3 py-2 whitespace-nowrap ${
                      col.numeric ? "text-right tabular-nums" : "text-left"
                    }`}
                    title={col.key === "name" ? ing.notes : undefined}
                  >
                    {ing[col.key]}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
