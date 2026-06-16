import solver from "javascript-lp-solver";
import ingredientsData from "../_data/ingredients.json" with { type: "json" };
import requirementsData from "../_data/requirements.json" with { type: "json" };

const NUTRIENT_KEYS = ["me_kcal", "cp", "cf", "fat", "ca", "p", "lysine", "methionine"];

// In practical mode these become advisory targets, not LP constraints.
// A rural farmer may not have synthetic amino acid supplements, and bird
// performance suffers only modestly when these are ~10-20% below target.
const PRACTICAL_ADVISORY = ["lysine", "methionine"];

// LP variables below this % in these categories are pruned and the model
// is re-solved — prevents impractical "add 0.3% blood meal" instructions.
const PRUNE_THRESHOLD_PCT = 1.0;
const PRUNE_CATEGORIES = new Set(["Energy", "Protein", "Protein/Energy", "Energy/Fibre"]);

export function getIngredients() {
  return ingredientsData;
}

export function getRequirements() {
  return requirementsData;
}

// ─── LP model builder ────────────────────────────────────────────────────────

function buildModel(ingredients, requirement, priceOverrides, practicalMode) {
  const model = {
    optimize: "cost",
    opType: "min",
    constraints: { total: { equal: 100 } },
    variables: {},
  };

  for (const key of NUTRIENT_KEYS) {
    if (practicalMode && PRACTICAL_ADVISORY.includes(key)) continue;
    const req = requirement.nutrients[key];
    if (!req) continue;
    const c = {};
    if (req.min !== undefined) c.min = req.min * 100;
    if (req.max !== undefined) c.max = req.max * 100;
    model.constraints[key] = c;
  }

  for (const ing of ingredients) {
    if (ing.maxInclusion !== undefined) model.constraints[`max_${ing.id}`] = { max: ing.maxInclusion };
    if (ing.minInclusion !== undefined) model.constraints[`min_${ing.id}`] = { min: ing.minInclusion };
  }

  for (const ing of ingredients) {
    const price = priceOverrides[ing.id] ?? ing.price;
    const v = { cost: price, total: 1 };
    for (const key of NUTRIENT_KEYS) v[key] = ing[key] ?? 0;
    if (ing.maxInclusion !== undefined) v[`max_${ing.id}`] = 1;
    if (ing.minInclusion !== undefined) v[`min_${ing.id}`] = 1;
    model.variables[ing.id] = v;
  }

  return model;
}

// ─── Infeasibility diagnosis ──────────────────────────────────────────────────
// Diagnosis is cumulative: first checks if practical mode alone fixes things
// (amino acid gap), then — with practical mode ON — checks which remaining
// macro constraint is still violated.  This correctly handles the common case
// where methionine AND phosphorus are both short simultaneously.

function diagnoseInfeasibility(ingredients, requirement, priceOverrides) {
  // Step 1: practical mode drops lysine/methionine — most common smallholder gap
  const practicalModel = buildModel(ingredients, requirement, priceOverrides, true);
  if (solver.Solve(practicalModel).feasible) {
    return (
      "Your ingredient mix cannot reach the commercial amino acid targets (lysine/methionine) " +
      "using natural ingredients alone — synthetic L-Lysine HCl and DL-Methionine are needed for " +
      "strict compliance. Enable Practical Mode below to relax these to advisory targets. " +
      "Birds will still grow well; performance improves slightly when you can source fishmeal (mukene)."
    );
  }

  // Step 2: with practical mode ON, try dropping each macro constraint one at a time
  const macroProbes = [
    {
      drop: ["ca"],
      hint: "No calcium source selected. Add limestone — it is cheap, widely available, and essential to prevent rickets and soft shells.",
    },
    {
      drop: ["p"],
      hint: "Phosphorus is short. Add DCP or increase fishmeal (mukene) — both are good available-phosphorus sources.",
    },
    {
      drop: ["cp"],
      hint: "Not enough protein in your selection. Add soybean meal, sunflower cake, or fishmeal (mukene).",
    },
    {
      drop: ["me_kcal"],
      hint: "Not enough energy. Add more maize, cassava chips, or full-fat soya.",
    },
  ];

  for (const { drop, hint } of macroProbes) {
    const model = buildModel(ingredients, requirement, priceOverrides, true);
    for (const key of drop) delete model.constraints[key];
    if (solver.Solve(model).feasible) return hint;
  }

  return (
    "Too few ingredients to build a complete diet. You need at least: one energy source (maize), " +
    "one protein source (soybean meal or fishmeal), limestone for calcium, and DCP for phosphorus."
  );
}

// ─── Main formulate function ──────────────────────────────────────────────────

export function formulate(
  ingredientIds,
  requirementId,
  priceOverrides = {},
  options = {}
) {
  const { practicalMode = false, nirsOverrides = {} } = options;

  const allIngredients = getIngredients();
  const requirements = getRequirements();

  const requirement = requirements.find((r) => r.id === requirementId);
  if (!requirement) throw new Error(`Unknown requirement profile: ${requirementId}`);

  let ingredients = allIngredients.filter((ing) => ingredientIds.includes(ing.id));
  if (ingredients.length === 0) throw new Error("No valid ingredients selected");

  const warnings = [];
  const concentrates = ingredients.filter((ing) => ing.isConcentrate);

  if (concentrates.length > 1) {
    return {
      feasible: false,
      message:
        "Only one commercial concentrate can be used at a time. Please select a single concentrate brand, or deselect concentrates entirely to formulate from raw ingredients only.",
      requirement,
      warnings,
    };
  }

  if (concentrates.length === 1) {
    const concentrate = concentrates[0];
    const restricted = new Set(concentrate.restrictedIngredients || []);
    const excluded = ingredients.filter((ing) => restricted.has(ing.id));
    ingredients = ingredients.filter((ing) => !restricted.has(ing.id));

    if (excluded.length > 0) {
      warnings.push(
        `${concentrate.name} already supplies vitamins, trace minerals and amino acids at calibrated levels. ` +
          `${excluded.map((e) => e.name).join(", ")} ${excluded.length === 1 ? "was" : "were"} removed from this formulation ` +
          `to avoid over-supplementing and causing nutrient toxicity. Follow the dilution ratio printed on the concentrate bag.`
      );
    }
  }

  // Apply NIR-measured nutrient overrides (replace book values with scanned values)
  if (Object.keys(nirsOverrides).length > 0) {
    ingredients = ingredients.map((ing) => {
      const ov = nirsOverrides[ing.id];
      return ov ? { ...ing, ...ov } : ing;
    });
  }

  const nirsIngredientIds = Object.keys(nirsOverrides).filter((id) =>
    ingredients.some((i) => i.id === id)
  );

  // ── First LP solve ──────────────────────────────────────────────────────────
  let activeIngredients = [...ingredients];
  let model = buildModel(activeIngredients, requirement, priceOverrides, practicalMode);
  let result = solver.Solve(model);

  if (!result.feasible) {
    // Provide a targeted hint about what's missing
    const hint = diagnoseInfeasibility(activeIngredients, requirement, priceOverrides);
    return {
      feasible: false,
      message: hint,
      requirement,
      warnings,
    };
  }

  // ── Post-solve pruning ──────────────────────────────────────────────────────
  // Remove LP variables that ended up below the practical threshold (e.g. 0.3%
  // blood meal) and re-solve.  Only applies to bulk ingredients — minerals and
  // micro-additives are left as-is because their small amounts are intentional.
  const toPrune = activeIngredients.filter(
    (ing) =>
      PRUNE_CATEGORIES.has(ing.category) &&
      !ing.minInclusion &&
      (result[ing.id] ?? 0) > 0 &&
      (result[ing.id] ?? 0) < PRUNE_THRESHOLD_PCT
  );

  if (toPrune.length > 0) {
    const pruneIds = new Set(toPrune.map((i) => i.id));
    const prunedIngredients = activeIngredients.filter((ing) => !pruneIds.has(ing.id));
    const prunedModel = buildModel(prunedIngredients, requirement, priceOverrides, practicalMode);
    const prunedResult = solver.Solve(prunedModel);
    if (prunedResult.feasible) {
      activeIngredients = prunedIngredients;
      result = prunedResult;
    }
    // If pruned model is infeasible those tiny ingredients were load-bearing; keep original
  }

  // ── Build output mix ────────────────────────────────────────────────────────
  const mix = activeIngredients
    .map((ing) => ({ ingredient: ing, percent: result[ing.id] ?? 0 }))
    .filter((m) => m.percent > 0.01)
    .sort((a, b) => b.percent - a.percent);

  // Nutrient analysis of the final mix
  const analysis = {};
  for (const key of NUTRIENT_KEYS) {
    let total = 0;
    for (const { ingredient, percent } of mix) {
      total += ((ingredient[key] ?? 0) * percent) / 100;
    }
    analysis[key] = Math.round(total * 100) / 100;
  }

  // ── Deficiency report (practical mode) ─────────────────────────────────────
  // Advisory nutrients were not enforced in the LP — tell the user how far off
  // the formula is so they can decide whether it's acceptable.
  const deficiencies = [];
  if (practicalMode) {
    for (const key of PRACTICAL_ADVISORY) {
      const req = requirement.nutrients[key];
      if (!req?.min) continue;
      if (analysis[key] < req.min) {
        const gap = Math.round((req.min - analysis[key]) * 100) / 100;
        const pct = Math.round((gap / req.min) * 100);
        deficiencies.push({ nutrient: key, value: analysis[key], target: req.min, gap, pct });
      }
    }
  }

  const costPer100kg = result.result;
  const costPerKg = Math.round((costPer100kg / 100) * 100) / 100;

  return {
    feasible: true,
    practicalMode,
    requirement,
    mix: mix.map((m) => ({
      id: m.ingredient.id,
      name: m.ingredient.name,
      percent: Math.round(m.percent * 100) / 100,
      price: priceOverrides[m.ingredient.id] ?? m.ingredient.price,
    })),
    analysis,
    costPerKg,
    costPer100kg: Math.round(costPer100kg * 100) / 100,
    warnings,
    deficiencies,
    nirsIngredientIds,
  };
}
