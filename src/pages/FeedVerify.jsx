import { useCallback, useEffect, useRef, useState } from "react";
import { API_BASE_URL } from "../config.js";

const QC_PARAMS = [
  { key: "cp", label: "Crude Protein %", nirKey: "PROTEIN" },
  { key: "fat", label: "Fat %", nirKey: "FAT" },
  { key: "cf", label: "Crude Fibre %", nirKey: "FIBER" },
  { key: "starch", label: "Starch %", nirKey: "STARCH" },
  { key: "moisture", label: "Moisture %", nirKey: "MOISTURE" },
  { key: "ash", label: "Ash %", nirKey: "ASH" },
];

const TOLERANCE = 1.5; // % absolute deviation considered a warning

function statusIcon(diff, sd) {
  if (Math.abs(diff) <= (sd ?? TOLERANCE)) return { icon: "✓", cls: "text-green-700 bg-green-50" };
  if (Math.abs(diff) <= (sd ?? TOLERANCE) * 2) return { icon: "⚠", cls: "text-amber-700 bg-amber-50" };
  return { icon: "✗", cls: "text-red-700 bg-red-50" };
}

export default function FeedVerify() {
  const [nirScan, setNirScan] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [expected, setExpected] = useState({});
  const [lastFormula, setLastFormula] = useState(null);
  const inputRef = useRef();

  // Pre-populate expected values from the last formula run in the Formulate page
  useEffect(() => {
    try {
      const saved = localStorage.getItem("hnf_last_formula");
      if (saved) {
        const parsed = JSON.parse(saved);
        setLastFormula(parsed);
        const { analysis } = parsed;
        setExpected({
          cp: analysis.cp ?? "",
          fat: analysis.fat ?? "",
          cf: analysis.cf ?? "",
          moisture: "",
          starch: "",
          ash: "",
        });
      }
    } catch {}
  }, []);

  async function handleFile(file) {
    setError(null);
    setNirScan(null);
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
      setNirScan(data);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  function onDrop(e) {
    e.preventDefault();
    handleFile(e.dataTransfer.files[0]);
  }

  const rows = QC_PARAMS.map(({ key, label, nirKey }) => {
    const actual = nirScan?.proximate?.[nirKey.toLowerCase()] ?? nirScan?.nutrients?.[key];
    const exp = expected[key] !== undefined && expected[key] !== "" ? parseFloat(expected[key]) : null;
    const rawParam = nirScan?.rawParams?.[nirKey];
    const sd = rawParam?.sd;

    let diff = null;
    let status = null;
    if (actual != null && exp != null) {
      diff = parseFloat((actual - exp).toFixed(2));
      status = statusIcon(diff, sd);
    }

    return { key, label, actual, exp, diff, status, sd };
  });

  const anyComparison = rows.some((r) => r.status != null);
  const pass = anyComparison && rows.filter((r) => r.status).every((r) => r.status.icon === "✓");

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-green-800">Feed Verification (QC)</h1>
        <p className="text-sm text-stone-500 mt-1">
          Scan your finished mixed feed with NIR, then compare the actual nutrient values against your formula's expected values.
        </p>
      </div>

      {/* Last formula banner */}
      {lastFormula && (
        <div className="bg-green-50 border border-green-200 rounded-xl p-3 text-sm text-green-800 flex items-start justify-between gap-3">
          <span>
            Expected values pre-filled from your last formula:{" "}
            <strong>{lastFormula.requirement?.label}</strong>
            {lastFormula.date && (
              <span className="text-green-600 text-xs ml-1">
                ({new Date(lastFormula.date).toLocaleDateString()})
              </span>
            )}
          </span>
          <button
            className="text-xs text-green-700 underline shrink-0"
            onClick={() => { setExpected({}); setLastFormula(null); }}
          >
            Clear
          </button>
        </div>
      )}

      {/* Upload zone */}
      <div
        onDragOver={(e) => e.preventDefault()}
        onDrop={onDrop}
        onClick={() => inputRef.current?.click()}
        className="border-2 border-dashed border-stone-300 rounded-xl p-8 text-center cursor-pointer hover:border-green-400 hover:bg-stone-50 transition-colors"
      >
        <input
          ref={inputRef}
          type="file"
          accept=".pdf,application/pdf"
          className="hidden"
          onChange={(e) => handleFile(e.target.files[0])}
        />
        <p className="text-stone-500 text-sm">
          {loading ? "Parsing finished feed scan…" : "Drop the NIR scan PDF of your mixed feed here"}
        </p>
      </div>

      {error && (
        <div className="bg-red-50 border border-red-200 rounded-xl p-4 text-red-700 text-sm">{error}</div>
      )}

      {nirScan && (
        <div className="bg-white rounded-xl border border-stone-200 p-4 text-sm">
          <p className="font-medium text-stone-700">{nirScan.meta.name ?? nirScan.meta.productLabel}</p>
          <p className="text-stone-400 text-xs">{nirScan.meta.supplier} · {nirScan.meta.date}</p>
          {nirScan.hasWarnings && (
            <p className="text-amber-600 text-xs mt-1">⚠ Some NIR values are outside calibration range — use with caution.</p>
          )}
        </div>
      )}

      {/* Comparison table */}
      <div className="bg-white rounded-xl border border-stone-200 p-5">
        <div className="flex items-center justify-between mb-3">
          <h2 className="font-semibold text-stone-700 text-sm">Expected vs Actual</h2>
          {anyComparison && (
            <span
              className={`text-xs font-bold px-2 py-1 rounded-full ${
                pass ? "bg-green-100 text-green-800" : "bg-red-100 text-red-800"
              }`}
            >
              {pass ? "PASS" : "ISSUES FOUND"}
            </span>
          )}
        </div>
        <table className="min-w-full text-sm">
          <thead>
            <tr className="bg-stone-50 text-stone-600">
              <th className="px-3 py-2 text-left">Nutrient</th>
              <th className="px-3 py-2 text-right">Expected %</th>
              <th className="px-3 py-2 text-right">NIR Actual %</th>
              <th className="px-3 py-2 text-right">Deviation</th>
              <th className="px-3 py-2 text-center">Status</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(({ key, label, actual, exp, diff, status }) => (
              <tr key={key} className="border-t border-stone-100">
                <td className="px-3 py-2 text-stone-700">{label}</td>
                <td className="px-3 py-2 text-right">
                  <input
                    type="number"
                    step="0.1"
                    placeholder="—"
                    value={expected[key] ?? ""}
                    onChange={(e) =>
                      setExpected((prev) => ({ ...prev, [key]: e.target.value }))
                    }
                    className="w-20 border border-stone-300 rounded px-1 py-0.5 text-right text-sm"
                  />
                </td>
                <td className="px-3 py-2 text-right font-medium tabular-nums">
                  {actual != null ? `${actual}` : "—"}
                </td>
                <td className="px-3 py-2 text-right tabular-nums text-stone-500">
                  {diff != null ? (diff > 0 ? `+${diff}` : `${diff}`) : "—"}
                </td>
                <td className="px-3 py-2 text-center">
                  {status ? (
                    <span className={`text-xs font-semibold px-2 py-0.5 rounded ${status.cls}`}>
                      {status.icon}
                    </span>
                  ) : (
                    "—"
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="text-xs text-stone-400 mt-3">
          Enter expected values from your formula. ✓ = within 1 SD · ⚠ = within 2 SD · ✗ = outside 2 SD.
        </p>
      </div>
    </div>
  );
}
