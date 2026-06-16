import { useCallback, useRef, useState } from "react";
import { API_BASE_URL } from "../config.js";
import { useNirsBatches } from "../hooks/useNirsBatches.js";

const CONFIDENCE_LABEL = {
  ok: { text: "Good", cls: "text-green-700 bg-green-50" },
  warn: { text: "Warning", cls: "text-amber-700 bg-amber-50" },
  high_gh: { text: "Outside calibration", cls: "text-red-700 bg-red-50" },
  high_t: { text: "Unusual value", cls: "text-red-700 bg-red-50" },
  estimated: { text: "Estimated", cls: "text-blue-700 bg-blue-50" },
};

const NUTRIENT_DISPLAY = {
  cp: "Crude Protein %",
  fat: "Fat %",
  cf: "Crude Fibre %",
  starch: "Starch %",
  moisture: "Moisture %",
  ash: "Ash %",
  p_total: "Total Phosphorus %",
  p: "Avail. P % (est.)",
  me_kcal: "ME kcal/kg (est.)",
};

function ConfidenceBadge({ flag }) {
  const c = CONFIDENCE_LABEL[flag] ?? CONFIDENCE_LABEL.ok;
  return (
    <span className={`text-xs font-medium px-1.5 py-0.5 rounded ${c.cls}`}>{c.text}</span>
  );
}

function FileDropZone({ onFile, loading }) {
  const inputRef = useRef();
  const [dragging, setDragging] = useState(false);

  const handleFile = (file) => {
    if (file?.type === "application/pdf" || file?.name?.endsWith(".pdf")) {
      onFile(file);
    }
  };

  const onDrop = useCallback(
    (e) => {
      e.preventDefault();
      setDragging(false);
      handleFile(e.dataTransfer.files[0]);
    },
    [onFile]
  );

  return (
    <div
      onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
      onDragLeave={() => setDragging(false)}
      onDrop={onDrop}
      onClick={() => inputRef.current?.click()}
      className={`border-2 border-dashed rounded-xl p-10 text-center cursor-pointer transition-colors ${
        dragging
          ? "border-green-500 bg-green-50"
          : "border-stone-300 hover:border-green-400 hover:bg-stone-50"
      }`}
    >
      <input
        ref={inputRef}
        type="file"
        accept=".pdf,application/pdf"
        className="hidden"
        onChange={(e) => handleFile(e.target.files[0])}
      />
      <p className="text-stone-500 text-sm">
        {loading ? "Parsing PDF…" : "Drop a FOSS NutriOpt PDF here, or click to select"}
      </p>
      <p className="text-xs text-stone-400 mt-1">Accepts NIRS DS3 F reports (ingredient or finished feed scans)</p>
    </div>
  );
}

export default function NirsUpload() {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [result, setResult] = useState(null);
  const [savedId, setSavedId] = useState(null);
  const { batches, saveBatch, removeBatch } = useNirsBatches();

  async function handleFile(file) {
    setError(null);
    setResult(null);
    setSavedId(null);
    setLoading(true);
    try {
      const base64 = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = (e) => resolve(e.target.result.split(",")[1]);
        reader.onerror = reject;
        reader.readAsDataURL(file);
      });

      const res = await fetch(`${API_BASE_URL}/nirs-parse`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pdf: base64 }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Parse failed");
      setResult({ ...data, filename: file.name });
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  function handleSave() {
    const id = saveBatch(result);
    setSavedId(id);
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-green-800">NIR Sample Upload</h1>
        <p className="text-sm text-stone-500 mt-1">
          Upload a FOSS NutriOpt sample report to use actual measured nutrient values in your formulation instead of book values.
        </p>
      </div>

      <FileDropZone onFile={handleFile} loading={loading} />

      {error && (
        <div className="bg-red-50 border border-red-200 rounded-xl p-4 text-red-700 text-sm">{error}</div>
      )}

      {result && (
        <div className="space-y-4">
          {/* Metadata */}
          <div className="bg-white rounded-xl border border-stone-200 p-5 space-y-3">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 className="font-semibold text-green-800 text-base">{result.meta.name ?? result.meta.productLabel}</h2>
                {result.meta.supplier && (
                  <p className="text-sm text-stone-500">Supplier: {result.meta.supplier}</p>
                )}
                {result.meta.date && (
                  <p className="text-sm text-stone-500">Date: {result.meta.date}</p>
                )}
              </div>
              <span
                className={`text-xs font-semibold px-2 py-1 rounded-full ${
                  result.isFinishedFeed
                    ? "bg-blue-100 text-blue-800"
                    : "bg-green-100 text-green-800"
                }`}
              >
                {result.isFinishedFeed ? "Finished Feed (QC)" : "Raw Ingredient"}
              </span>
            </div>

            {result.hasWarnings && (
              <div className="bg-amber-50 border border-amber-200 rounded-lg px-3 py-2 text-xs text-amber-800">
                Some parameters are outside the NIR calibration range — values may be less precise. Consider wet-chemistry verification for flagged nutrients.
              </div>
            )}

            {result.suggestedIngredientId && (
              <p className="text-xs text-stone-500">
                Matched to ingredient: <strong>{result.suggestedIngredientId}</strong>
              </p>
            )}
          </div>

          {/* Nutrient table */}
          <div className="bg-white rounded-xl border border-stone-200 p-5">
            <h3 className="font-semibold text-stone-700 mb-3 text-sm">NIR Measured Values</h3>
            <table className="min-w-full text-sm">
              <thead>
                <tr className="bg-stone-50 text-stone-600">
                  <th className="px-3 py-2 text-left">Nutrient</th>
                  <th className="px-3 py-2 text-right">Value</th>
                  <th className="px-3 py-2 text-right">Range (95%)</th>
                  <th className="px-3 py-2 text-right">Confidence</th>
                </tr>
              </thead>
              <tbody>
                {Object.entries(NUTRIENT_DISPLAY).map(([key, label]) => {
                  const val = result.nutrients[key];
                  if (val == null) return null;
                  // Get range from rawParam if available
                  const nirKey = key === "cp" ? "PROTEIN"
                    : key === "fat" ? (result.rawParams.FAT ? "FAT" : "FAT_HYDROLYSIS")
                    : key === "cf" ? "FIBER"
                    : key === "starch" ? "STARCH"
                    : key === "moisture" ? "MOISTURE"
                    : key === "ash" ? "ASH"
                    : key === "p_total" ? "P"
                    : null;
                  const raw = nirKey ? result.rawParams[nirKey] : null;
                  const flag = result.confidenceFlags[key];
                  return (
                    <tr key={key} className="border-t border-stone-100">
                      <td className="px-3 py-2 text-stone-700">{label}</td>
                      <td className="px-3 py-2 text-right font-medium tabular-nums">
                        {key === "me_kcal" ? val.toLocaleString() : val}
                        {key === "me_kcal" ? "" : " %"}
                      </td>
                      <td className="px-3 py-2 text-right tabular-nums text-stone-400 text-xs">
                        {raw ? `${raw.min} – ${raw.max}` : "—"}
                      </td>
                      <td className="px-3 py-2 text-right">
                        {flag ? <ConfidenceBadge flag={flag} /> : <ConfidenceBadge flag="ok" />}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            <p className="text-xs text-stone-400 mt-2">
              Available P estimated at 35% of total P for plant ingredients. ME estimated from proximate analysis (Janssen 1989 / proximate equation).
            </p>
          </div>

          {/* Save button */}
          {!result.isFinishedFeed && (
            <div className="flex items-center gap-3">
              {savedId ? (
                <p className="text-sm text-green-700 font-medium">
                  Saved — this batch is now available in the Formulate page.
                </p>
              ) : (
                <button
                  onClick={handleSave}
                  className="px-4 py-2 rounded-md bg-green-700 text-white font-medium text-sm hover:bg-green-800"
                >
                  Save batch for formulation
                </button>
              )}
            </div>
          )}

          {result.isFinishedFeed && (
            <div className="bg-blue-50 border border-blue-200 rounded-xl p-4 text-sm text-blue-800">
              This is a finished feed scan. Use the <strong>Feed Verification</strong> page to compare these results against a formula.
            </div>
          )}
        </div>
      )}

      {/* Saved batches */}
      {batches.length > 0 && (
        <div className="bg-white rounded-xl border border-stone-200 p-5">
          <h3 className="font-semibold text-stone-700 mb-3 text-sm">Saved NIR Batches</h3>
          <div className="space-y-2">
            {batches.map((b) => (
              <div key={b.id} className="flex items-center justify-between text-sm border border-stone-100 rounded-lg px-3 py-2">
                <div>
                  <span className="font-medium">{b.meta.name ?? b.meta.productLabel}</span>
                  <span className="text-stone-400 ml-2">{b.meta.supplier} · {b.meta.date}</span>
                  {b.hasWarnings && <span className="ml-2 text-amber-600 text-xs">⚠ flags</span>}
                </div>
                <button
                  onClick={() => removeBatch(b.id)}
                  className="text-xs text-stone-400 hover:text-red-500"
                >
                  Remove
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
