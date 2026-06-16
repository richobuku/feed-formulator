import { useEffect, useState } from "react";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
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

const COMPANY = "Harvest Nutritious Feeds";
const DEFAULT_SELECTED = new Set(["maize", "soybean_meal"]);

// ── PDF export ─────────────────────────────────────────────────────────────────
function exportToPDF(result, batchSizeKg) {
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  const now = new Date().toLocaleDateString("en-UG", { day: "2-digit", month: "short", year: "numeric" });
  const pageW = doc.internal.pageSize.getWidth();

  // Green header bar
  doc.setFillColor(21, 128, 61);
  doc.rect(0, 0, pageW, 22, "F");
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(14);
  doc.setFont("helvetica", "bold");
  doc.text(COMPANY, 14, 10);
  doc.setFontSize(9);
  doc.setFont("helvetica", "normal");
  doc.text("Least-Cost Feed Formula", 14, 17);
  doc.text(`Generated: ${now}`, pageW - 14, 17, { align: "right" });

  doc.setTextColor(30, 30, 30);
  doc.setFontSize(12);
  doc.setFont("helvetica", "bold");
  doc.text(result.requirement.label, 14, 32);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.text(`Batch size: ${batchSizeKg} kg`, 14, 39);

  let y = 47;
  if (result.practicalMode) {
    doc.setTextColor(180, 90, 0);
    doc.text("Note: Practical Mode — amino acid targets are advisory only", 14, y);
    doc.setTextColor(30, 30, 30);
    y += 6;
  }

  // Ingredients table
  doc.setFontSize(10);
  doc.setFont("helvetica", "bold");
  doc.text("Ingredients", 14, y + 2);
  autoTable(doc, {
    startY: y + 5,
    head: [["Ingredient", "% of mix", `kg (${batchSizeKg}kg batch)`, "UGX/kg", "Cost (UGX)"]],
    body: result.quantities.map((q) => [
      q.name,
      `${q.percent}%`,
      `${q.kg}`,
      q.price.toLocaleString(),
      Math.round(q.price * q.kg).toLocaleString(),
    ]),
    foot: [["Total", "100%", `${batchSizeKg} kg`, "", Math.round(result.totalCost).toLocaleString()]],
    headStyles: { fillColor: [21, 128, 61], textColor: 255, fontStyle: "bold" },
    footStyles: { fillColor: [240, 248, 240], fontStyle: "bold" },
    alternateRowStyles: { fillColor: [248, 252, 248] },
    margin: { left: 14, right: 14 },
    styles: { fontSize: 9 },
  });
  y = doc.lastAutoTable.finalY + 5;

  // Cost summary
  doc.setFontSize(11);
  doc.setFont("helvetica", "bold");
  doc.setTextColor(21, 128, 61);
  doc.text(
    `Total cost: UGX ${Math.round(result.totalCost).toLocaleString()}   ·   UGX ${result.costPerKg.toLocaleString()} per kg`,
    14, y + 5
  );
  doc.setTextColor(30, 30, 30);
  y += 14;

  // Nutrient analysis
  const nutrientRows = Object.entries(NUTRIENT_LABELS).map(([key, label]) => {
    const target = result.requirement.nutrients[key];
    if (!target) return null;
    const targetText =
      target.min !== undefined && target.max !== undefined
        ? `${target.min} – ${target.max}`
        : target.min !== undefined ? `≥ ${target.min}` : `≤ ${target.max}`;
    const val = result.analysis[key];
    const ok =
      (target.min === undefined || val >= target.min) &&
      (target.max === undefined || val <= target.max);
    return [label, val, targetText, ok ? "✓" : "⚠"];
  }).filter(Boolean);

  doc.setFont("helvetica", "bold");
  doc.setFontSize(10);
  doc.text("Nutrient Analysis", 14, y);
  autoTable(doc, {
    startY: y + 3,
    head: [["Nutrient", "This formula", "Target", ""]],
    body: nutrientRows,
    headStyles: { fillColor: [21, 128, 61], textColor: 255, fontStyle: "bold" },
    alternateRowStyles: { fillColor: [248, 252, 248] },
    columnStyles: { 3: { halign: "center" } },
    margin: { left: 14, right: 14 },
    styles: { fontSize: 9 },
  });
  y = doc.lastAutoTable.finalY + 8;

  // Mixing instructions
  if (y > 240) { doc.addPage(); y = 20; }
  doc.setFont("helvetica", "bold");
  doc.setFontSize(10);
  doc.text("Mixing Instructions", 14, y);
  y += 5;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  result.mixingInstructions.forEach((step, i) => {
    const lines = doc.splitTextToSize(`${i + 1}. ${step}`, pageW - 28);
    doc.text(lines, 14, y);
    y += lines.length * 5 + 1;
    if (y > 270) { doc.addPage(); y = 20; }
  });

  // Deficiency advisory
  if (result.deficiencies?.length > 0) {
    y += 4;
    if (y > 250) { doc.addPage(); y = 20; }
    doc.setFillColor(255, 251, 235);
    doc.setDrawColor(217, 119, 6);
    const boxH = 8 + result.deficiencies.length * 5;
    doc.roundedRect(14, y, pageW - 28, boxH, 2, 2, "FD");
    doc.setTextColor(120, 53, 15);
    doc.setFont("helvetica", "bold");
    doc.text("Advisory (Practical Mode):", 17, y + 5);
    doc.setFont("helvetica", "normal");
    result.deficiencies.forEach((d, i) => {
      doc.text(
        `${NUTRIENT_LABELS[d.nutrient]}: ${d.value} (target ≥${d.target} — ${d.pct}% below)`,
        17, y + 10 + i * 5
      );
    });
    doc.setTextColor(30, 30, 30);
  }

  // Page footer
  const pageCount = doc.internal.getNumberOfPages();
  for (let p = 1; p <= pageCount; p++) {
    doc.setPage(p);
    doc.setFontSize(7);
    doc.setTextColor(150);
    doc.text(`${COMPANY} · Page ${p} of ${pageCount}`, pageW / 2, 290, { align: "center" });
  }

  doc.save(`HNF-${result.requirement.id}-${Date.now()}.pdf`);
}

// ── WhatsApp summary text ──────────────────────────────────────────────────────
function buildWhatsAppText(result, batchSizeKg) {
  const lines = [
    `*${COMPANY} — Feed Formula*`,
    `*${result.requirement.label}* · ${batchSizeKg}kg batch`,
    "",
    "*Ingredients:*",
    ...result.quantities.map((q) => `• ${q.name}: ${q.kg}kg (${q.percent}%)`),
    "",
    `*Total cost: UGX ${Math.round(result.totalCost).toLocaleString()}* (${result.costPerKg.toLocaleString()} /kg)`,
    "",
    "*Nutrients achieved:*",
    `• Protein: ${result.analysis.cp}%`,
    `• Energy: ${result.analysis.me_kcal} kcal/kg`,
    `• Calcium: ${result.analysis.ca}%`,
    `• Phosphorus: ${result.analysis.p}%`,
    `• Lysine: ${result.analysis.lysine}%`,
    `• Methionine: ${result.analysis.methionine}%`,
  ];
  if (result.deficiencies?.length > 0) {
    lines.push("", "⚠ Advisory (practical mode):");
    result.deficiencies.forEach((d) =>
      lines.push(`• ${NUTRIENT_LABELS[d.nutrient]}: ${d.value}% (target ≥${d.target}%)`)
    );
  }
  return lines.join("\n");
}

// ── Component ──────────────────────────────────────────────────────────────────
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
  const [waNumber, setWaNumber] = useState("");
  const [showWaModal, setShowWaModal] = useState(false);

  useEffect(() => {
    Promise.all([
      fetch(`${API_BASE_URL}/ingredients`).then((r) => r.json()),
      fetch(`${API_BASE_URL}/requirements`).then((r) => r.json()),
    ]).then(([ings, reqs]) => {
      setIngredients(ings);
      setRequirements(reqs);
      setRequirementId(reqs[0]?.id ?? "");
      const initSelected = {};
      const initPrices = {};
      for (const ing of ings) {
        initSelected[ing.id] = DEFAULT_SELECTED.has(ing.id);
        initPrices[ing.id] = ing.price;
      }
      setSelected(initSelected);
      setPrices(initPrices);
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
        // Auto-select suggested companion ingredients (e.g. maize_bran for layer concentrates)
        for (const sugId of ing.suggestedIngredients ?? []) {
          next[sugId] = true;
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
    if (ingredientIds.length === 0) { setError("Select at least one ingredient."); return; }
    setSubmitting(true);
    try {
      const res = await fetch(`${API_BASE_URL}/formulate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ingredientIds, requirementId, prices, batchSizeKg: Number(batchSizeKg), practicalMode }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to formulate");
      setResult(data);
      if (data.feasible) {
        try {
          localStorage.setItem(
            "hnf_last_formula",
            JSON.stringify({ analysis: data.analysis, requirement: data.requirement, date: new Date().toISOString() })
          );
        } catch {}
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  function sendWhatsApp() {
    const num = waNumber.replace(/\D/g, "");
    if (!num) return;
    window.open(`https://wa.me/${num}?text=${encodeURIComponent(buildWhatsAppText(result, batchSizeKg))}`, "_blank");
    setShowWaModal(false);
  }

  const requirement = requirements.find((r) => r.id === requirementId);
  const visibleIngredients = ingredients.filter((ing) => {
    if (!ing.isConcentrate) return true;
    if (!requirement) return true;
    if (ing.species !== requirement.species) return false;
    // If the concentrate declares allowed stages, only show it for those stages
    if (ing.stages) return ing.stages.includes(requirementId);
    return true;
  });
  const categories = [...new Set(visibleIngredients.map((i) => i.category))];

  return (
    <div className="space-y-5">
      <h1 className="text-xl font-bold text-green-800">Make a Least-Cost Formula</h1>

      <form onSubmit={handleSubmit} className="space-y-5 bg-white rounded-xl border border-stone-200 p-4 sm:p-5">
        {/* Bird type + batch */}
        <div className="grid sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium text-stone-700 mb-1">Bird type / stage</label>
            <select
              value={requirementId}
              onChange={(e) => setRequirementId(e.target.value)}
              className="w-full border border-stone-300 rounded-md px-2 py-2 bg-white text-sm"
            >
              {requirements.map((r) => <option key={r.id} value={r.id}>{r.label}</option>)}
            </select>
            {requirement && <p className="text-xs text-stone-500 mt-1">{requirement.description}</p>}
          </div>
          <div>
            <label className="block text-sm font-medium text-stone-700 mb-1">Batch size (kg)</label>
            <input
              type="number" min="1" value={batchSizeKg}
              onChange={(e) => setBatchSizeKg(e.target.value)}
              className="w-full border border-stone-300 rounded-md px-2 py-2 text-sm"
            />
            <p className="text-xs text-stone-500 mt-1">70 kg = one standard bag</p>
          </div>
        </div>

        {/* Practical mode */}
        <label className="flex items-start gap-3 cursor-pointer select-none p-3 rounded-lg border border-amber-200 bg-amber-50">
          <input
            type="checkbox" checked={practicalMode}
            onChange={(e) => setPracticalMode(e.target.checked)}
            className="mt-0.5 accent-green-700 shrink-0"
          />
          <span className="text-sm text-stone-700">
            <span className="font-semibold text-amber-800">Practical Mode</span>
            {" "}— use when you cannot source D-methionine or L-lysine supplements.
            The LP will skip those as hard constraints. Birds still grow well; add fishmeal (mukene) to naturally top up amino acids.
          </span>
        </label>

        {/* Ingredients */}
        <div>
          <p className="text-sm font-medium text-stone-700 mb-1">
            Tick what you can buy locally, update prices to match your market
          </p>
          <p className="text-xs text-stone-500 mb-3">
            {activeConcentrate
              ? "Concentrate selected — only tick your grain/protein source. Micro-ingredients are already in the concentrate bag."
              : "Default: maize + soybean meal. Add limestone, DCP, salt and premix if you have them. Or pick a concentrate to skip all micro-ingredients at once."}
          </p>

          <div className="space-y-4">
            {categories.map((cat) => (
              <div key={cat}>
                <h3 className="text-xs font-semibold text-green-700 uppercase tracking-wide mb-1.5">{cat}</h3>
                <div className="grid sm:grid-cols-2 gap-1.5">
                  {visibleIngredients.filter((ing) => ing.category === cat).map((ing) => {
                    const disabled = isDisabled(ing);
                    return (
                      <label
                        key={ing.id}
                        className={`flex items-center justify-between gap-2 border rounded-lg px-2 py-1.5 text-sm transition-colors ${
                          disabled
                            ? "border-stone-100 text-stone-400 bg-stone-50"
                            : selected[ing.id]
                            ? "border-green-300 bg-green-50"
                            : "border-stone-200 hover:border-stone-300 bg-white"
                        }`}
                        title={disabled ? "Already supplied by the concentrate — do not add separately." : ing.notes}
                      >
                        <span className="flex items-center gap-2 min-w-0">
                          <input
                            type="checkbox"
                            checked={!disabled && !!selected[ing.id]}
                            disabled={disabled}
                            onChange={() => toggleIngredient(ing.id)}
                            className="shrink-0 accent-green-700"
                          />
                          <span className="truncate text-xs sm:text-sm">{ing.name}</span>
                        </span>
                        <span className="flex items-center gap-1 text-stone-500 shrink-0">
                          <input
                            type="number" min="0"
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

          {activeConcentrate && (
            <div className="mt-3 p-3 bg-amber-50 border border-amber-200 rounded-lg text-xs text-amber-800">
              <strong>{activeConcentrate.name}:</strong> {activeConcentrate.notes}
            </div>
          )}
        </div>

        <button
          type="submit" disabled={submitting}
          className="w-full sm:w-auto px-6 py-2.5 rounded-lg bg-green-700 text-white font-semibold hover:bg-green-800 disabled:opacity-50 text-sm"
        >
          {submitting ? "Calculating…" : "Generate Least-Cost Formula"}
        </button>
        {error && <p className="text-red-600 text-sm">{error}</p>}
      </form>

      {/* Infeasible */}
      {result && !result.feasible && (
        <div className="bg-amber-50 border border-amber-300 rounded-xl p-4 text-amber-900">
          <p className="font-semibold mb-1">No feasible formula found</p>
          <p className="text-sm">{result.message}</p>
          {!practicalMode && (
            <button
              onClick={() => setPracticalMode(true)}
              className="mt-3 text-xs px-3 py-1.5 rounded-md bg-amber-100 hover:bg-amber-200 font-medium border border-amber-300"
            >
              Retry in Practical Mode (relax amino acid targets)
            </button>
          )}
        </div>
      )}

      {/* Warnings */}
      {result?.warnings?.length > 0 && (
        <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 space-y-1 text-amber-800">
          <p className="font-semibold text-sm">Safety notes</p>
          {result.warnings.map((w, i) => <p key={i} className="text-sm">{w}</p>)}
        </div>
      )}

      {/* ── Results ── */}
      {result?.feasible && (
        <div className="space-y-4">

          {/* Deficiency advisory */}
          {result.deficiencies?.length > 0 && (
            <div className="bg-amber-50 border border-amber-300 rounded-xl p-4 text-sm text-amber-900">
              <p className="font-semibold mb-1">Advisory — amino acids below commercial targets</p>
              {result.deficiencies.map((d) => (
                <p key={d.nutrient}>
                  {NUTRIENT_LABELS[d.nutrient]}: {d.value}% · target ≥{d.target}% ({d.pct}% below).
                  Add fishmeal (mukene) to close this gap naturally.
                </p>
              ))}
            </div>
          )}

          {/* Action buttons */}
          <div className="flex flex-wrap gap-2">
            <button
              onClick={() => exportToPDF(result, batchSizeKg)}
              className="flex items-center gap-2 px-4 py-2 rounded-lg bg-green-700 text-white text-sm font-medium hover:bg-green-800"
            >
              <svg xmlns="http://www.w3.org/2000/svg" className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 10v6m0 0l-3-3m3 3l3-3M3 17v3a1 1 0 001 1h16a1 1 0 001-1v-3"/>
              </svg>
              Download PDF
            </button>
            <button
              onClick={() => setShowWaModal(true)}
              className="flex items-center gap-2 px-4 py-2 rounded-lg bg-[#25d366] text-white text-sm font-medium hover:bg-[#1fb958]"
            >
              <svg xmlns="http://www.w3.org/2000/svg" className="w-4 h-4" fill="currentColor" viewBox="0 0 24 24">
                <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z"/>
              </svg>
              Share on WhatsApp
            </button>
          </div>

          {/* Recipe table */}
          <div className="bg-white rounded-xl border border-stone-200 p-4 sm:p-5">
            <h2 className="font-semibold text-green-800 mb-3 text-sm sm:text-base">
              Your Recipe — {result.requirement.label} · {batchSizeKg}kg batch
            </h2>
            <div className="overflow-x-auto -mx-4 px-4 sm:mx-0 sm:px-0">
              <table className="min-w-full text-xs sm:text-sm">
                <thead>
                  <tr className="bg-green-50 text-green-900">
                    <th className="px-3 py-2 text-left">Ingredient</th>
                    <th className="px-3 py-2 text-right">%</th>
                    <th className="px-3 py-2 text-right">kg</th>
                    <th className="px-3 py-2 text-right hidden sm:table-cell">UGX/kg</th>
                    <th className="px-3 py-2 text-right">Cost (UGX)</th>
                  </tr>
                </thead>
                <tbody>
                  {result.quantities.map((q) => (
                    <tr key={q.id} className="border-t border-stone-100">
                      <td className="px-3 py-2">{q.name}</td>
                      <td className="px-3 py-2 text-right tabular-nums">{q.percent}%</td>
                      <td className="px-3 py-2 text-right tabular-nums font-medium">{q.kg} kg</td>
                      <td className="px-3 py-2 text-right tabular-nums hidden sm:table-cell">{q.price.toLocaleString()}</td>
                      <td className="px-3 py-2 text-right tabular-nums">{Math.round(q.price * q.kg).toLocaleString()}</td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="border-t-2 border-stone-300 font-bold bg-green-50">
                    <td className="px-3 py-2">Total</td>
                    <td className="px-3 py-2 text-right">100%</td>
                    <td className="px-3 py-2 text-right">{batchSizeKg} kg</td>
                    <td className="px-3 py-2 text-right hidden sm:table-cell text-stone-600 font-normal">
                      UGX {result.costPerKg.toLocaleString()} /kg
                    </td>
                    <td className="px-3 py-2 text-right text-green-800">
                      {Math.round(result.totalCost).toLocaleString()}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
            <p className="text-xs text-stone-500 mt-2 sm:hidden">
              Cost per kg: UGX {result.costPerKg.toLocaleString()}
            </p>
          </div>

          {/* Nutrient analysis */}
          <div className="bg-white rounded-xl border border-stone-200 p-4 sm:p-5">
            <h2 className="font-semibold text-green-800 mb-3 text-sm sm:text-base">
              Nutrient Analysis vs Target
            </h2>
            <div className="overflow-x-auto -mx-4 px-4 sm:mx-0 sm:px-0">
              <table className="min-w-full text-xs sm:text-sm">
                <thead>
                  <tr className="bg-green-50 text-green-900">
                    <th className="px-3 py-2 text-left">Nutrient</th>
                    <th className="px-3 py-2 text-right">Formula</th>
                    <th className="px-3 py-2 text-right">Target</th>
                    <th className="px-3 py-2 text-center w-8"></th>
                  </tr>
                </thead>
                <tbody>
                  {Object.entries(NUTRIENT_LABELS).map(([key, label]) => {
                    const target = result.requirement.nutrients[key];
                    if (!target) return null;
                    const targetText =
                      target.min !== undefined && target.max !== undefined
                        ? `${target.min}–${target.max}`
                        : target.min !== undefined ? `≥${target.min}` : `≤${target.max}`;
                    const val = result.analysis[key];
                    const ok =
                      (target.min === undefined || val >= target.min) &&
                      (target.max === undefined || val <= target.max);
                    const advisory = result.practicalMode && ["lysine", "methionine"].includes(key);
                    return (
                      <tr key={key} className="border-t border-stone-100">
                        <td className="px-3 py-2">{label}</td>
                        <td className="px-3 py-2 text-right tabular-nums font-medium">{val}</td>
                        <td className="px-3 py-2 text-right tabular-nums text-stone-500">{targetText}</td>
                        <td className="px-3 py-2 text-center font-bold">
                          {advisory ? <span className="text-amber-500">~</span>
                            : ok ? <span className="text-green-600">✓</span>
                            : <span className="text-red-500">✗</span>}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            {result.practicalMode && (
              <p className="text-xs text-amber-600 mt-2">~ = advisory only (Practical Mode)</p>
            )}
          </div>

          {/* Mixing instructions */}
          <div className="bg-white rounded-xl border border-stone-200 p-4 sm:p-5">
            <h2 className="font-semibold text-green-800 mb-3 text-sm sm:text-base">How to Mix This Feed</h2>
            <ol className="list-decimal list-inside space-y-2 text-sm text-stone-700">
              {result.mixingInstructions.map((step, i) => <li key={i} className="leading-snug">{step}</li>)}
            </ol>
          </div>
        </div>
      )}

      {/* WhatsApp modal */}
      {showWaModal && (
        <div
          className="fixed inset-0 bg-black/40 flex items-end sm:items-center justify-center z-50 p-4"
          onClick={(e) => { if (e.target === e.currentTarget) setShowWaModal(false); }}
        >
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-sm p-6 space-y-4">
            <h3 className="font-semibold text-stone-800 text-base">Share on WhatsApp</h3>
            <p className="text-sm text-stone-500">Enter the farmer's WhatsApp number with country code.</p>
            <input
              type="tel"
              placeholder="+256 700 000 000"
              value={waNumber}
              onChange={(e) => setWaNumber(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && sendWhatsApp()}
              className="w-full border border-stone-300 rounded-lg px-3 py-2.5 text-sm"
              autoFocus
            />
            <div className="flex gap-2">
              <button
                onClick={sendWhatsApp}
                disabled={!waNumber.trim()}
                className="flex-1 py-2.5 rounded-lg bg-[#25d366] text-white text-sm font-semibold hover:bg-[#1fb958] disabled:opacity-50"
              >
                Send
              </button>
              <button
                onClick={() => setShowWaModal(false)}
                className="flex-1 py-2.5 rounded-lg bg-stone-100 text-stone-700 text-sm hover:bg-stone-200"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
