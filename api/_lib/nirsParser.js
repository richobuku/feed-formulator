import { createRequire } from "module";
import { estimateME } from "./meEstimator.js";

const require = createRequire(import.meta.url);
const pdfParse = require("pdf-parse");

// NIR parameters we care about and their mapping to our nutrient keys
const PARAM_MAP = {
  PROTEIN: "cp",
  FAT: "fat",
  FAT_HYDROLYSIS: "fat",
  FIBER: "cf",
  STARCH: "starch",
  P: "p_total", // total P — available P is ~35% of total for plant ingredients
  MOISTURE: "moisture",
  ASH: "ash",
};

// Confidence thresholds (from FOSS NutriOpt spec)
const GH_ACTION = 4.0;
const NH_WARNING = 1.5;
const T_ACTION = 3.0;
const T_WARNING = 2.5;

function confidenceLevel(gh, nh, tStat) {
  if (gh > GH_ACTION) return "high_gh"; // well outside calibration space
  if (Math.abs(tStat) > T_ACTION) return "high_t"; // parameter value unusual
  if (nh > NH_WARNING || Math.abs(tStat) > T_WARNING) return "warn";
  return "ok";
}

// Maps common 0_Name product values to our ingredient IDs
const PRODUCT_NAME_MAP = {
  "broiler feed": null, // finished feed, not a raw ingredient
  "layer feed": null,
  "sunflower cake": "sunflower_cake",
  "soybean meal": "soybean_meal",
  "full fat soya": "full_fat_soya",
  "cottonseed cake": "cottonseed_cake",
  "fish meal": "fish_meal",
  "blood meal": "blood_meal",
  "meat bone meal": "mbm",
  "maize": "maize",
  "maize bran": "maize_bran",
  "wheat bran": "wheat_bran",
  "rice bran": "rice_bran",
  "cassava meal": "cassava_meal",
  "molasses": "molasses",
  "limestone": "limestone",
  "dcp": "dcp",
  "salt": "salt",
  "layer concentrate": null, // concentrate — handled separately
  "broiler concentrate": null,
};

function guessIngredientId(productName) {
  if (!productName) return null;
  const lower = productName.toLowerCase().trim();
  for (const [key, id] of Object.entries(PRODUCT_NAME_MAP)) {
    if (lower.includes(key)) return id;
  }
  return null;
}

function isFinishedFeed(productName, nrsProductLabel) {
  const combined = `${productName ?? ""} ${nrsProductLabel ?? ""}`.toLowerCase();
  return combined.includes("feed") && !combined.includes("meal") && !combined.includes("cake");
}

export async function parseNirsReport(pdfBuffer) {
  const data = await pdfParse(pdfBuffer);
  const text = data.text;

  // Split into trimmed non-empty lines
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  // --- Sample metadata ---
  const meta = {
    productLabel: null, // from "Product:" header line (NRS product type)
    name: null,         // from "0_Name product"
    supplier: null,     // from "1_Origin_supplier"
    date: null,         // from "3_Date"
    sampleId: null,     // from "4_Sample ID"
    additionalInfo: null,
    analysisDate: null,
    analysisTime: null,
  };

  // pdf-parse extracts columns in visual right-to-left order for this PDF layout.
  // Metadata fields appear as: "VALUE key_label" (value before label).
  // Parameter rows appear as: "GH NAME NH t-stat SD Max Min Value %"
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i];
    // Product label appears on the line AFTER "Product:"
    if (l === "Product:" && lines[i + 1]) {
      meta.productLabel = lines[i + 1].trim();
    }
    if (l.startsWith("Analysis date:")) meta.analysisDate = l.replace("Analysis date:", "").trim();
    if (l.startsWith("Analysis time:")) meta.analysisTime = l.replace("Analysis time:", "").trim();

    // Metadata fields: value appears BEFORE the label key in extracted text
    const m0 = l.match(/^(.+?)0_Name\s+product\s*$/);
    if (m0) meta.name = m0[1].trim();
    const m1 = l.match(/^(.+?)1_Origin_supplier\s*$/);
    if (m1) meta.supplier = m1[1].trim();
    const m3 = l.match(/^(.+?)3_Date\s*$/);
    if (m3) meta.date = m3[1].trim();
    const m4 = l.match(/^(.+?)4_Sample\s+ID\s*$/);
    if (m4) meta.sampleId = m4[1].trim();
    const m2 = l.match(/^(.+?)2_Additional\s+information\s*$/);
    if (m2) meta.additionalInfo = m2[1].trim();
  }

  // --- Parameter table ---
  // Extracted text column order: GH  NAME  NH  t-stat  [SD Max Min concatenated]  Value %
  // SD, Max, Min, and Value run together without spaces after the t-stat.
  // We isolate Value using a dot-boundary algorithm:
  //   between two consecutive dots sits (decimal digits of number N) + (integer digits of N+1).
  //   We try 2, 1, then 3 decimal chars for the "Min" number and validate against nutrient ranges.
  const PARAM_RANGES = {
    PROTEIN: [4, 60], FAT: [0.5, 35], FAT_HYDROLYSIS: [0.5, 35],
    FIBER: [0.5, 55], MOISTURE: [2, 30], ASH: [0.5, 50],
    STARCH: [8, 75], P: [0.05, 6],
  };

  function extractValue(blob, paramKey) {
    const [lo, hi] = PARAM_RANGES[paramKey] ?? [0, 100];
    const dotPositions = [];
    for (let i = 0; i < blob.length; i++) {
      if (blob[i] === ".") dotPositions.push(i);
    }
    if (dotPositions.length === 0) return parseFloat(blob);
    const lastDot = dotPositions[dotPositions.length - 1];
    const decimalStr = blob.slice(lastDot + 1);
    if (dotPositions.length === 1) return parseFloat(blob);
    const prevDot = dotPositions[dotPositions.length - 2];
    const interstitial = blob.slice(prevDot + 1, lastDot);
    for (const skip of [2, 1, 3]) {
      const intStr = interstitial.slice(skip);
      const candidate = intStr === "" ? parseFloat("0." + decimalStr)
        : parseFloat(intStr + "." + decimalStr);
      if (!isNaN(candidate) && candidate >= lo && candidate <= hi) return candidate;
    }
    return parseFloat(blob.slice(lastDot - 2));
  }

  // Pattern: GH  NAME  NH  t-stat  blob " %"
  // GH, NH, and t-stat always have exactly 2 decimal places in FOSS NutriOpt reports.
  // Using \d+\.\d{2} for each prevents greedy overlap into the blob.
  // Blob may include a negative Min (rare, e.g. protein in mineral concentrate).
  const paramPattern =
    /^(\d+\.\d{2})(PROTEIN|FAT(?:_HYDROLYSIS)?|MOISTURE|ASH|FIBER|STARCH|P)(\d+\.\d{2})(-?\d+\.\d{2})([-\d.]+)\s+%/;

  const rawParams = {};
  for (const line of lines) {
    const m = line.match(paramPattern);
    if (m) {
      const gh = parseFloat(m[1]);
      const key = m[2];
      const nh = parseFloat(m[3]);
      const tStat = parseFloat(m[4]);
      const blob = m[5];
      const value = extractValue(blob, key);
      rawParams[key] = {
        value,
        gh,
        nh,
        tStat,
        confidence: confidenceLevel(gh, nh, tStat),
      };
    }
  }

  // --- Derived / mapped nutrient values ---
  const proximate = {};
  const nutrients = {};
  const confidenceFlags = {};

  for (const [nirKey, nutrientKey] of Object.entries(PARAM_MAP)) {
    if (!rawParams[nirKey]) continue;
    const r = rawParams[nirKey];
    proximate[nirKey.toLowerCase()] = r.value;
    nutrients[nutrientKey] = r.value;
    if (r.confidence !== "ok") {
      confidenceFlags[nutrientKey] = r.confidence;
    }
  }

  // Convert total P to available P (approx 35% for plant ingredients, 100% for inorganic)
  // We store both; available P is used in formulation
  if (nutrients.p_total != null) {
    nutrients.p = parseFloat((nutrients.p_total * 0.35).toFixed(3));
  }

  // Estimate ME from proximate values
  const meEst = estimateME({
    cp: proximate.protein,
    fat: proximate.fat ?? proximate.fat_hydrolysis,
    cf: proximate.fiber,
    starch: proximate.starch,
    moisture: proximate.moisture,
    ash: proximate.ash,
  });

  if (meEst != null) {
    nutrients.me_kcal = meEst;
    // ME estimated — mark as estimated rather than measured
    confidenceFlags.me_kcal = "estimated";
  }

  // --- Classify the sample ---
  const isFinished = isFinishedFeed(meta.name, meta.productLabel);
  const ingredientId = isFinished ? null : guessIngredientId(meta.name);

  return {
    meta,
    rawParams,
    nutrients,       // mapped to our formulator keys (cp, fat, cf, p, me_kcal, etc.)
    proximate,       // raw NIR values for display (protein %, fat %, ...)
    confidenceFlags, // per-nutrient confidence: "ok" | "warn" | "high_gh" | "high_t" | "estimated"
    isFinishedFeed: isFinished,
    suggestedIngredientId: ingredientId,
    hasWarnings: Object.values(confidenceFlags).some((f) => f !== "estimated"),
  };
}
