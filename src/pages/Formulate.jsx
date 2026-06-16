import { useEffect, useState } from "react";
import { API_BASE_URL } from "../config.js";

const NUTRIENT_LABELS = {
  me_kcal: "ME (kcal/kg)",
  cp: "Crude Protein %",
  cf: "Crude Fibre %",
  fat: "Fat %",
  ca: "Calcium %",
  p: "Avail. Phosphorus %",
  lysine: "Lysine %",
  methionine: "Methionine %",
};

// Only maize + soybean pre-selected — everything else is opt-in so the farmer
// only ticks what they can actually buy locally.
const DEFAULT_SELECTED = new Set(["maize", "soybean_meal"]);

export default function Formulate() {
  const [ingredients, setIngredients] = useState([]);
  const [requirements, setRequirements] = useState([]);
  const [selected, setSelected] = useState({});
  const [prices, setPrices] = useState({});
  const [requirementId, setRequirementId] = useState("");
  const [batchSizeKg, setBatchSizeKg] = useState(70);
  const [practicalMode, setPracticalMode] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    Promise.all([
      fetch(`${API_BASE_URL}/ingredients`).then((r) => r.json()),
      fetch(`${API_BASE_URL}/requirements`).then((r) => r.json()),
    ]).then(([ings, reqs]) => {
      setIngredients(ings);
      setRequirements(reqs);
      setRequirementId(reqs[0]?.id ?? "");
      const initialSelected = {};
      const initialPrices = {};
      for (const ing of ings) {
        initialSelected[ing.id] = DEFAULT_SELECTED.has(ing.id);
        initialPrices[ing.id] = ing.price;
      }
      setSelected(initialSelected);
      setPrices(initialPrices);
    });
  }, []);

  function toggleIngredient(id) {
    setSelected((prev) => {
      const next = { ...prev, [id]: !prev[id] };
      const ing = ingredients.find((i) => i.id === id);
      if (ing?.isConcentrate && next[id]) {
        for (const other of ingredients) {
          if (other.id === id) continue;
          if (other.isConcentrate) next[other.id] = false;
          if (ing.restrictedIngredients?.includes(other.id)) next[other.id] = false;
        }
      }
      return next;
    });
  }

  const activeConcentrate = ingredients.find((i) => i.isConcentrate && selected[i.id]);

  function isDisabled(ing) {
    if (!activeConcentrate) return false;
    if (ing.id === activeConcentrate.id) return false;
    if (ing.isConcentrate) return true;
    return activeConcentrate.restrictedIngredients?.includes(ing.id) ?? false;
  }

  function updatePrice(id, value) {
    setPrices((prev) => ({ ...prev, [id]: Number(value) }));
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError(null);
    setResult(null);
    const ingredientIds = Object.entries(selected)
      .filter(([, v]) => v)
      .map(([id]) => id);
    if (ingredientIds.length === 0) {
      setError("Select at least one ingredient.");
      return;
    }
    setSubmitting(true);
    try {
      const res = await fetch(`${API_BASE_URL}/formulate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ingredientIds,
          requirementId,
          prices,
          batchSizeKg: Number(batchSizeKg),
          practicalMode,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to formulate");
      setResult(data);
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  const requirement = requirements.find((r) => r.id === requirementId);
  const visibleIngredients = ingredients.filter(
    (ing) => !ing.isConcentrate || !requirement || ing.species === requirement.species
  );
  const categories = [...new Set(visibleIngredients.map((i) => i.category))];
  const selectedCount = Object.values(selected).filter(Boolean).length;

  return (
    <div className="space-y-6">
      <h1 className="text-xl font-bold text-green-800">Make a Least-Cost Formula</h1>

      <form onSubmit={handleSubmit} className="space-y-5 bg-white rounded-xl border border-stone-200 p-4 sm:p-5">
        {/* Bird type + batch size */}
        <div className="grid sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium text-stone-700 mb-1">Bird type / stage</label>
            <select
              value={requirementId}
              onChange={(e) => setRequirementId(e.target.value)}
              className="w-full border border-stone-300 rounded-md px-2 py-2 bg-white text-sm"
            >
              {requirements.map((r) => (
                <option key={r.id} value={r.id}>{r.label}</option>
              ))}
            </select>
            {requirement && (
              <p className="text-xs text-stone-500 mt-1">{requirement.description}</p>
            )}
          </div>
          <div>
            <label className="block text-sm font-medium text-stone-700 mb-1">Batch size (kg)</label>
            <input
              type="number"
              min="1"
              value={batchSizeKg}
              onChange={(e) => setBatchSizeKg(e.target.value)}
              className="w-full border border-stone-300 rounded-md px-2 py-2 text-sm"
            />
            <p className="text-xs text-stone-500 mt-1">e.g. 70 kg = one standard bag</p>
          </div>
        </div>

        {/* Practical mode */}
        <label className="flex items-start gap-3 p-3 bg-amber-50 border border-amber-200 rounded-lg cursor-pointer">
          <input
            type="checkbox"
            checked={practicalMode}
            onChange={(e) => setPracticalMode(e.target.checked)}
            className="mt-0.5 accent-amber-600 shrink-0"
          />
          <div>
            <p className="text-sm font-medium text-amber-900">Practical Mode — recommended for small farms</p>
            <p className="text-xs text-amber-700 mt-0.5">
              Relaxes strict amino acid targets (lysine, methionine). Enable if you cannot source synthetic
              amino acid supplements locally. Birds perform well on a balanced natural diet.
            </p>
          </div>
        </label>

        {/* Concentrate guidance or scratch-formulation tip */}
        {activeConcentrate ? (
          <div className="p-3 bg-green-50 border border-green-200 rounded-lg">
            <p className="text-sm font-semibold text-green-800">✓ {activeConcentrate.name} selected</p>
            <p className="text-xs text-green-700 mt-1">{activeConcentrate.notes}</p>
          </div>
        ) : (
          <div className="p-3 bg-sky-50 border border-sky-200 rounded-lg text-xs text-sky-900 space-y-1">
            <p className="font-semibold">Which ingredients do you need?</p>
            <p>
              <strong>With a concentrate (e.g. Koudijs, Hendrix, NuScience):</strong> tick only the
              concentrate + maize + optionally soybean meal. The bag already contains premix,
              DL-methionine, DCP, salt and other micro-ingredients — no need to add them separately.
            </p>
            <p>
              <strong>From raw ingredients (no concentrate):</strong> you will need an energy source
              (maize), a protein source (soybean meal / sunflower cake), limestone, DCP, salt and
              premix. Enable Practical Mode above if you can't find synthetic amino acids.
            </p>
          </div>
        )}

        {/* Ingredient grid */}
        <div>
          <div className="flex items-center justify-between mb-2">
            <p className="text-sm font-medium text-stone-700">Tick the ingredients you can buy locally</p>
            <span className="text-xs text-stone-500 bg-stone-100 px-2 py-0.5 rounded-full">{selectedCount} selected</span>
          </div>

          <div className="space-y-4">
            {categories.map((cat) => (
              <div key={cat}>
                <h3 className="text-xs font-semibold text-green-700 uppercase tracking-wide mb-1">{cat}</h3>
                <div className="grid sm:grid-cols-2 gap-2">
                  {visibleIngredients
                    .filter((ing) => ing.category === cat)
                    .map((ing) => {
                      const disabled = isDisabled(ing);
                      const checked = !disabled && !!selected[ing.id];
                      return (
                        <label
                          key={ing.id}
                          className={`flex items-center justify-between gap-2 border rounded-md px-2 py-2 text-sm transition-colors ${
                            disabled
                              ? "border-stone-100 text-stone-400 bg-stone-50 cursor-not-allowed"
                              : checked
                              ? "border-green-300 bg-green-50 cursor-pointer"
                              : "border-stone-200 cursor-pointer hover:border-green-200 hover:bg-green-50/40"
                          }`}
                          title={
                            disabled
                              ? "Supplied by the selected concentrate — adding it separately risks over-supplementation."
                              : ing.notes
                          }
                        >
                          <span className="flex items-center gap-2 min-w-0">
                            <input
                              type="checkbox"
                              checked={checked}
                              disabled={disabled}
                              onChange={() => toggleIngredient(ing.id)}
                              className="shrink-0 accent-green-700"
                            />
                            <span className="truncate text-xs sm:text-sm">{ing.name}</span>
                          </span>
                          <span className="flex items-center gap-1 text-stone-500 shrink-0">
                            <input
                              type="number"
                              min="0"
                              value={prices[ing.id] ?? ing.price}
                              disabled={disabled}
                              onChange={(e) => updatePrice(ing.id, e.target.value)}
                              className="w-16 sm:w-20 border border-stone-300 rounded px-1 py-0.5 text-right text-xs disabled:bg-stone-100"
                            />
                            <span className="text-xs hidden sm:inline">UGX/kg</span>
                          </span>
                        </label>
                      );
                    })}
                </div>
              </div>
            ))}
          </div>
        </div>

        <button
          type="submit"
          disabled={submitting}
          className="w-full sm:w-auto px-6 py-2.5 rounded-md bg-green-700 text-white font-semibold hover:bg-green-800 disabled:opacity-50 text-sm"
        >
          {submitting ? "Calculating…" : "Generate Least-Cost Formula"}
        </button>
        {error && <p className="text-red-600 text-sm">{error}</p>}
      </form>

      {/* Infeasible */}
      {result && !result.feasible && (
        <div className="bg-red-50 border border-red-200 rounded-xl p-4 text-red-800">
          <p className="font-semibold text-sm mb-1">No feasible formula found</p>
          <p className="text-sm">{result.message}</p>
          {!practicalMode && (
            <button
              className="mt-3 text-xs underline text-red-600"
              onClick={() => { setPracticalMode(true); setResult(null); }}
            >
              Try again with Practical Mode on →
            </button>
          )}
        </div>
      )}

      {/* Concentrate safety warnings */}
      {result?.warnings?.length > 0 && (
        <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 text-amber-800 space-y-1">
          <p className="font-semibold text-sm">Safety notes</p>
          {result.warnings.map((w, i) => (
            <p key={i} className="text-xs">{w}</p>
          ))}
        </div>
      )}

      {/* Amino acid deficiency alerts (practical mode) */}
      {result?.deficiencies?.length > 0 && (
        <div className="bg-orange-50 border border-orange-200 rounded-xl p-4 text-orange-900">
          <p className="font-semibold text-sm mb-2">Amino acid targets not fully met (advisory)</p>
          {result.deficiencies.map((d) => (
            <p key={d.nutrient} className="text-xs mt-1">
              {NUTRIENT_LABELS[d.nutrient]}: formula gives <strong>{d.value}%</strong>, target ≥{" "}
              <strong>{d.target}%</strong> — {d.pct}% below. Add fishmeal (mukene) or{" "}
              {d.nutrient === "methionine" ? "DL-Methionine" : "L-Lysine HCl"} if available.
            </p>
          ))}
        </div>
      )}

      {/* Results */}
      {result?.feasible && (
        <div className="space-y-5">
          {/* Recipe */}
          <div className="bg-white rounded-xl border border-stone-200 p-4 sm:p-5">
            <h2 className="font-semibold text-green-800 mb-3 text-sm sm:text-base">
              Your Recipe — {result.batchSizeKg} kg of {result.requirement.label}
            </h2>
            <div className="overflow-x-auto -mx-4 sm:mx-0 px-4 sm:px-0">
              <table className="min-w-full text-xs sm:text-sm">
                <thead>
                  <tr className="bg-green-50 text-green-900">
                    <th className="px-3 py-2 text-left font-semibold">Ingredient</th>
                    <th className="px-3 py-2 text-right font-semibold">%</th>
                    <th className="px-3 py-2 text-right font-semibold">kg</th>
                    <th className="px-3 py-2 text-right font-semibold hidden sm:table-cell">UGX/kg</th>
                    <th className="px-3 py-2 text-right font-semibold">Cost (UGX)</th>
                  </tr>
                </thead>
                <tbody>
                  {result.quantities.map((q) => (
                    <tr key={q.id} className="border-t border-stone-100">
                      <td className="px-3 py-2">{q.name}</td>
                      <td className="px-3 py-2 text-right tabular-nums">{q.percent}%</td>
                      <td className="px-3 py-2 text-right tabular-nums font-medium">{q.kg} kg</td>
                      <td className="px-3 py-2 text-right tabular-nums hidden sm:table-cell">{(q.price ?? 0).toLocaleString()}</td>
                      <td className="px-3 py-2 text-right tabular-nums">{Math.round((q.price ?? 0) * q.kg).toLocaleString()}</td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="border-t-2 border-stone-300 font-semibold bg-green-50">
                    <td className="px-3 py-2">Total</td>
                    <td className="px-3 py-2 text-right">100%</td>
                    <td className="px-3 py-2 text-right">{result.batchSizeKg} kg</td>
                    <td className="px-3 py-2 text-right hidden sm:table-cell">{result.costPerKg.toLocaleString()} /kg</td>
                    <td className="px-3 py-2 text-right">{Math.round(result.totalCost).toLocaleString()}</td>
                  </tr>
                </tfoot>
              </table>
            </div>
            <p className="text-xs text-stone-500 mt-2">
              Cost per kg: <strong>UGX {result.costPerKg.toLocaleString()}</strong>
              {result.practicalMode && <span className="ml-2 text-amber-700">· Practical Mode active</span>}
            </p>
          </div>

          {/* Nutrient analysis */}
          <div className="bg-white rounded-xl border border-stone-200 p-4 sm:p-5">
            <h2 className="font-semibold text-green-800 mb-3 text-sm sm:text-base">Nutrient Analysis vs. Target</h2>
            <div className="overflow-x-auto -mx-4 sm:mx-0 px-4 sm:px-0">
              <table className="min-w-full text-xs sm:text-sm">
                <thead>
                  <tr className="bg-green-50 text-green-900">
                    <th className="px-3 py-2 text-left font-semibold">Nutrient</th>
                    <th className="px-3 py-2 text-right font-semibold">Formula</th>
                    <th className="px-3 py-2 text-right font-semibold">Target</th>
                    <th className="px-3 py-2 text-right font-semibold hidden sm:table-cell">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {Object.entries(NUTRIENT_LABELS).map(([key, label]) => {
                    const target = result.requirement.nutrients[key];
                    if (!target) return null;
                    const val = result.analysis[key];
                    const advisory = result.practicalMode && ["lysine", "methionine"].includes(key);
                    const ok =
                      (target.min === undefined || val >= target.min * 0.98) &&
                      (target.max === undefined || val <= target.max * 1.02);
                    const targetText =
                      target.min !== undefined && target.max !== undefined
                        ? `${target.min} – ${target.max}`
                        : target.min !== undefined
                        ? `≥ ${target.min}`
                        : `≤ ${target.max}`;
                    return (
                      <tr key={key} className="border-t border-stone-100">
                        <td className="px-3 py-2">{label}</td>
                        <td className={`px-3 py-2 text-right tabular-nums font-semibold ${
                          advisory ? "text-orange-600" : ok ? "text-green-700" : "text-red-600"
                        }`}>{val}</td>
                        <td className="px-3 py-2 text-right tabular-nums text-stone-500">{targetText}</td>
                        <td className="px-3 py-2 text-right hidden sm:table-cell">
                          {advisory ? <span className="text-orange-500 text-xs">advisory</span>
                            : ok ? <span className="text-green-600">✓</span>
                            : <span className="text-red-500">✗</span>}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Mixing instructions */}
          <div className="bg-white rounded-xl border border-stone-200 p-4 sm:p-5">
            <h2 className="font-semibold text-green-800 mb-3 text-sm sm:text-base">How to Mix This Feed</h2>
            <ol className="list-decimal list-inside space-y-2 text-xs sm:text-sm text-stone-700">
              {result.mixingInstructions.map((step, i) => (
                <li key={i}>{step}</li>
              ))}
            </ol>
          </div>
        </div>
      )}
    </div>
  );
}
