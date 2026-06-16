import { useEffect, useState } from "react";
import { API_BASE_URL } from "../config.js";
import { useNirsBatches } from "../hooks/useNirsBatches.js";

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

export default function Formulate() {
  const [ingredients, setIngredients] = useState([]);
  const [requirements, setRequirements] = useState([]);
  const [selected, setSelected] = useState({});
  const [prices, setPrices] = useState({});
  const [requirementId, setRequirementId] = useState("");
  const [batchSizeKg, setBatchSizeKg] = useState(70);
  const [result, setResult] = useState(null);
  const [error, setError] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [practicalMode, setPracticalMode] = useState(false);
  const { getBatchForIngredient } = useNirsBatches();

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
        // Pre-select common staples; everything else can be added by the farmer
        // Default selection: the practical minimum set a rural farmer can usually source.
        // Fishmeal (mukene) covers protein, lysine, methionine, Ca and P together —
        // reducing the need for synthetic amino acid supplements.
        // Default: practical minimum set for a rural Ugandan farmer.
        // Fishmeal (mukene) covers protein + amino acids + Ca + P together.
        // DCP fills the phosphorus gap that fishmeal alone can't fully cover.
        initialSelected[ing.id] = [
          "maize", "soybean_meal", "fish_meal", "limestone", "dcp", "salt", "premix",
        ].includes(ing.id);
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

      // Selecting a concentrate: deselect other concentrates and ingredients it
      // already covers (vitamins, minerals, amino acids) to avoid double-dosing.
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
      .filter(([, isSelected]) => isSelected)
      .map(([id]) => id);

    if (ingredientIds.length === 0) {
      setError("Select at least one ingredient.");
      return;
    }

    // Collect NIR-measured nutrient overrides for selected ingredients
    const nirsOverrides = {};
    for (const id of ingredientIds) {
      const batch = getBatchForIngredient(id);
      if (batch) nirsOverrides[id] = batch.nutrients;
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
          nirsOverrides: Object.keys(nirsOverrides).length ? nirsOverrides : undefined,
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

  return (
    <div className="space-y-6">
      <h1 className="text-xl font-bold text-green-800">Make a Least-Cost Formula</h1>

      <form onSubmit={handleSubmit} className="space-y-5 bg-white rounded-xl border border-stone-200 p-5">
        <div className="grid sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium text-stone-700 mb-1">
              Bird type / stage
            </label>
            <select
              value={requirementId}
              onChange={(e) => setRequirementId(e.target.value)}
              className="w-full border border-stone-300 rounded-md px-2 py-2 bg-white"
            >
              {requirements.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.label}
                </option>
              ))}
            </select>
            {requirements.find((r) => r.id === requirementId) && (
              <p className="text-xs text-stone-500 mt-1">
                {requirements.find((r) => r.id === requirementId).description}
              </p>
            )}
          </div>
          <div>
            <label className="block text-sm font-medium text-stone-700 mb-1">
              Batch size (kg)
            </label>
            <input
              type="number"
              min="1"
              value={batchSizeKg}
              onChange={(e) => setBatchSizeKg(e.target.value)}
              className="w-full border border-stone-300 rounded-md px-2 py-2"
            />
            <p className="text-xs text-stone-500 mt-1">e.g. 70kg = one bag of finished feed</p>
          </div>
        </div>

        <div>
          <label className="block text-sm font-medium text-stone-700 mb-2">
            Ingredients available to you (tick the ones you can buy locally, and update the
            price to match your market)
          </label>
          <div className="space-y-4">
            {categories.map((cat) => (
              <div key={cat}>
                <h3 className="text-xs font-semibold text-green-700 uppercase tracking-wide mb-1">
                  {cat}
                </h3>
                <div className="grid sm:grid-cols-2 gap-2">
                  {visibleIngredients
                    .filter((ing) => ing.category === cat)
                    .map((ing) => {
                      const disabled = isDisabled(ing);
                      const nirBatch = getBatchForIngredient(ing.id);
                      return (
                        <label
                          key={ing.id}
                          className={`flex items-center justify-between gap-2 border rounded-md px-2 py-1.5 text-sm ${
                            disabled
                              ? "border-stone-100 text-stone-400 bg-stone-50"
                              : nirBatch
                              ? "border-green-300 bg-green-50"
                              : "border-stone-200"
                          }`}
                          title={
                            disabled
                              ? "Already covered by the selected concentrate - not used in this formulation."
                              : nirBatch
                              ? `NIR values from ${nirBatch.meta.supplier ?? "scan"} (${nirBatch.meta.date ?? ""}) will be used`
                              : ing.notes
                          }
                        >
                          <span className="flex items-center gap-2">
                            <input
                              type="checkbox"
                              checked={!disabled && !!selected[ing.id]}
                              disabled={disabled}
                              onChange={() => toggleIngredient(ing.id)}
                            />
                            {ing.name}
                            {nirBatch && !disabled && (
                              <span className="text-xs font-medium text-green-700 bg-green-100 px-1.5 py-0.5 rounded">
                                NIR
                              </span>
                            )}
                          </span>
                          <span className="flex items-center gap-1 text-stone-500">
                            <input
                              type="number"
                              min="0"
                              value={prices[ing.id] ?? ing.price}
                              disabled={disabled}
                              onChange={(e) => updatePrice(ing.id, e.target.value)}
                              className="w-20 border border-stone-300 rounded px-1 py-0.5 text-right disabled:bg-stone-100"
                            />
                            <span className="text-xs">UGX/kg</span>
                          </span>
                        </label>
                      );
                    })}
                </div>
              </div>
            ))}
          </div>
          {activeConcentrate && (
            <p className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-md px-3 py-2 mt-3">
              <strong>{activeConcentrate.name} selected:</strong> {activeConcentrate.notes}
            </p>
          )}
        </div>

        <div className="border border-stone-200 rounded-lg p-4 bg-stone-50">
          <label className="flex items-start gap-3 cursor-pointer">
            <input
              type="checkbox"
              checked={practicalMode}
              onChange={(e) => setPracticalMode(e.target.checked)}
              className="mt-0.5"
            />
            <div>
              <span className="font-medium text-stone-800 text-sm">Practical Mode</span>
              <p className="text-xs text-stone-500 mt-0.5">
                Relaxes lysine and methionine targets — useful when synthetic amino acid supplements
                (L-Lysine, DL-Methionine) are not available locally. The formula will still meet
                protein and energy targets; any amino acid shortfall is shown clearly so you know
                the trade-off.
              </p>
            </div>
          </label>
        </div>

        <button
          type="submit"
          disabled={submitting}
          className="px-4 py-2 rounded-md bg-green-700 text-white font-medium hover:bg-green-800 disabled:opacity-50"
        >
          {submitting ? "Calculating..." : "Generate Least-Cost Formula"}
        </button>
        {error && <p className="text-red-600 text-sm">{error}</p>}
      </form>

      {result && !result.feasible && (
        <div className="bg-amber-50 border border-amber-200 rounded-xl p-5 text-amber-800 space-y-2">
          <p className="font-semibold">No feasible formula found with these ingredients</p>
          <p className="text-sm">{result.message}</p>
          {!practicalMode && (
            <p className="text-sm border-t border-amber-200 pt-2">
              You can also enable <strong>Practical Mode</strong> in the form above — it relaxes
              amino acid targets so you can formulate without synthetic supplements.
            </p>
          )}
        </div>
      )}

      {result && result.warnings && result.warnings.length > 0 && (
        <div className="bg-amber-50 border border-amber-200 rounded-xl p-5 text-amber-800 space-y-1">
          <p className="font-medium">Safety notes</p>
          {result.warnings.map((w, i) => (
            <p key={i} className="text-sm">
              {w}
            </p>
          ))}
        </div>
      )}

      {result && result.feasible && result.deficiencies && result.deficiencies.length > 0 && (
        <div className="bg-amber-50 border border-amber-200 rounded-xl p-5 text-amber-800 space-y-2">
          <p className="font-semibold">Practical Mode — amino acid trade-offs</p>
          <p className="text-xs text-amber-700">
            These nutrients are below the commercial target but were not enforced as hard
            constraints. Birds will still grow and produce — expect slightly lower feed conversion
            efficiency. Adding fishmeal (mukene) is the easiest way to close these gaps.
          </p>
          <div className="grid sm:grid-cols-2 gap-2 mt-1">
            {result.deficiencies.map((d) => (
              <div key={d.nutrient} className="bg-white border border-amber-200 rounded-md px-3 py-2 text-sm">
                <span className="font-medium capitalize">{NUTRIENT_LABELS[d.nutrient] ?? d.nutrient}</span>
                <div className="flex items-center gap-2 mt-0.5">
                  <span className="text-amber-700 font-mono">{d.value}%</span>
                  <span className="text-xs text-stone-400">vs target</span>
                  <span className="text-stone-600 font-mono">{d.target}%</span>
                  <span className="ml-auto text-xs bg-amber-100 text-amber-800 px-1.5 py-0.5 rounded">
                    -{d.pct}%
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {result && result.feasible && (
        <div className="space-y-5">
          <div className="bg-white rounded-xl border border-stone-200 p-5">
            <h2 className="font-semibold text-green-800 mb-3">
              Your Recipe for {result.batchSizeKg}kg — {result.requirement.label}
              {result.practicalMode && (
                <span className="ml-2 text-xs font-normal text-amber-600 bg-amber-100 px-2 py-0.5 rounded">
                  Practical Mode
                </span>
              )}
            </h2>
            <div className="overflow-x-auto">
              <table className="min-w-full text-sm">
                <thead>
                  <tr className="bg-green-50 text-green-900">
                    <th className="px-3 py-2 text-left">Ingredient</th>
                    <th className="px-3 py-2 text-right">% of mix</th>
                    <th className="px-3 py-2 text-right">Quantity (kg)</th>
                    <th className="px-3 py-2 text-right">Price (UGX/kg)</th>
                    <th className="px-3 py-2 text-right">Cost (UGX)</th>
                  </tr>
                </thead>
                <tbody>
                  {result.quantities.map((q) => (
                    <tr key={q.id} className="border-t border-stone-100">
                      <td className="px-3 py-2">{q.name}</td>
                      <td className="px-3 py-2 text-right tabular-nums">{q.percent}%</td>
                      <td className="px-3 py-2 text-right tabular-nums font-medium">{q.kg} kg</td>
                      <td className="px-3 py-2 text-right tabular-nums">{q.price}</td>
                      <td className="px-3 py-2 text-right tabular-nums">
                        {Math.round(q.price * q.kg).toLocaleString()}
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="border-t border-stone-300 font-semibold">
                    <td className="px-3 py-2">Total</td>
                    <td className="px-3 py-2 text-right">100%</td>
                    <td className="px-3 py-2 text-right">{result.batchSizeKg} kg</td>
                    <td className="px-3 py-2 text-right">
                      {result.costPerKg.toLocaleString()} / kg
                    </td>
                    <td className="px-3 py-2 text-right">
                      {Math.round(result.totalCost).toLocaleString()}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </div>

          <div className="bg-white rounded-xl border border-stone-200 p-5">
            <h2 className="font-semibold text-green-800 mb-3">
              Nutrient Analysis vs. Target ({result.requirement.label})
            </h2>
            <div className="overflow-x-auto">
              <table className="min-w-full text-sm">
                <thead>
                  <tr className="bg-green-50 text-green-900">
                    <th className="px-3 py-2 text-left">Nutrient</th>
                    <th className="px-3 py-2 text-right">This formula</th>
                    <th className="px-3 py-2 text-right">Target</th>
                  </tr>
                </thead>
                <tbody>
                  {Object.entries(NUTRIENT_LABELS).map(([key, label]) => {
                    const target = result.requirement.nutrients[key];
                    if (!target) return null;
                    const val = result.analysis[key];
                    const isDeficient =
                      result.deficiencies?.some((d) => d.nutrient === key) ||
                      (target.min !== undefined && val < target.min);
                    const targetText =
                      target.min !== undefined && target.max !== undefined
                        ? `${target.min} – ${target.max}`
                        : target.min !== undefined
                        ? `≥ ${target.min}`
                        : `≤ ${target.max}`;
                    return (
                      <tr
                        key={key}
                        className={`border-t border-stone-100 ${isDeficient ? "bg-amber-50" : ""}`}
                      >
                        <td className="px-3 py-2">
                          {label}
                          {isDeficient && (
                            <span className="ml-1.5 text-xs text-amber-600">▼ below target</span>
                          )}
                        </td>
                        <td
                          className={`px-3 py-2 text-right tabular-nums font-medium ${
                            isDeficient ? "text-amber-700" : ""
                          }`}
                        >
                          {val}
                        </td>
                        <td className="px-3 py-2 text-right tabular-nums text-stone-500">
                          {targetText}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          <div className="bg-white rounded-xl border border-stone-200 p-5">
            <h2 className="font-semibold text-green-800 mb-3">How to Mix This Feed</h2>
            <ol className="list-decimal list-inside space-y-2 text-sm text-stone-700">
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
