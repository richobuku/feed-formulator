import solver from "javascript-lp-solver";
import ingredientsData from "../_data/ingredients.json" with { type: "json" };
import requirementsData from "../_data/requirements.json" with { type: "json" };

const NUTRIENT_KEYS = ["me_kcal", "cp", "cf", "fat", "ca", "p", "lysine", "methionine"];

export function getIngredients() {
  return ingredientsData;
}

export function getRequirements() {
  return requirementsData;
}

/**
 * Build and solve a least-cost LP model.
 * @param {string[]} ingredientIds - ids of ingredients the farmer has access to
 * @param {string} requirementId - id of the nutrient requirement profile
 * @param {object} priceOverrides - { [ingredientId]: pricePerKg } local prices
 */
export function formulate(ingredientIds, requirementId, priceOverrides = {}, nirsOverrides = {}) {
  const allIngredients = getIngredients();
  const requirements = getRequirements();

  const requirement = requirements.find((r) => r.id === requirementId);
  if (!requirement) {
    throw new Error(`Unknown requirement profile: ${requirementId}`);
  }

  let ingredients = allIngredients.filter((ing) => ingredientIds.includes(ing.id));
  if (ingredients.length === 0) {
    throw new Error("No valid ingredients selected");
  }

  const warnings = [];
  const concentrates = ingredients.filter((ing) => ing.isConcentrate);

  if (concentrates.length > 1) {
    return {
      feasible: false,
      message:
        "Only one commercial concentrate can be used at a time. Please select a single concentrate brand, or deselect concentrates entirely to formulate from raw ingredients only.",
      requirement,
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

  // Apply NIR-measured nutrient overrides — replace book values with actual scanned values
  if (Object.keys(nirsOverrides).length > 0) {
    ingredients = ingredients.map((ing) => {
      const overrides = nirsOverrides[ing.id];
      if (!overrides) return ing;
      return { ...ing, ...overrides };
    });
  }

  const nirsIngredientIds = Object.keys(nirsOverrides).filter((id) =>
    ingredients.some((i) => i.id === id)
  );

  const model = {
    optimize: "cost",
    opType: "min",
    constraints: {
      total: { equal: 100 },
    },
    variables: {},
  };

  // Nutrient constraints (per 100kg basis, since each variable is kg per 100kg)
  for (const key of NUTRIENT_KEYS) {
    const req = requirement.nutrients[key];
    if (!req) continue;
    const constraint = {};
    if (req.min !== undefined) constraint.min = req.min * 100;
    if (req.max !== undefined) constraint.max = req.max * 100;
    model.constraints[key] = constraint;
  }

  // Inclusion-rate constraints per ingredient
  for (const ing of ingredients) {
    if (ing.maxInclusion !== undefined) {
      model.constraints[`max_${ing.id}`] = { max: ing.maxInclusion };
    }
    if (ing.minInclusion !== undefined) {
      model.constraints[`min_${ing.id}`] = { min: ing.minInclusion };
    }
  }

  // Variables: kg of ingredient per 100kg of finished feed
  for (const ing of ingredients) {
    const price = priceOverrides[ing.id] ?? ing.price;
    const variable = {
      cost: price,
      total: 1,
    };
    for (const key of NUTRIENT_KEYS) {
      variable[key] = ing[key] ?? 0;
    }
    if (ing.maxInclusion !== undefined) variable[`max_${ing.id}`] = 1;
    if (ing.minInclusion !== undefined) variable[`min_${ing.id}`] = 1;

    model.variables[ing.id] = variable;
  }

  const result = solver.Solve(model);

  if (!result.feasible) {
    return {
      feasible: false,
      message:
        "No feasible formulation found with the selected ingredients and prices. Try adding more ingredients (especially protein, calcium or phosphorus sources) or relaxing the inclusion limits.",
      requirement,
      warnings,
    };
  }

  // Build per-ingredient mix (percent of total mix, kg per 100kg)
  const mix = ingredients
    .map((ing) => {
      const pct = result[ing.id] ?? 0;
      return { ingredient: ing, percent: pct };
    })
    .filter((m) => m.percent > 0.01)
    .sort((a, b) => b.percent - a.percent);

  // Nutrient analysis of the final mix (per kg of feed)
  const analysis = {};
  for (const key of NUTRIENT_KEYS) {
    let total = 0;
    for (const { ingredient, percent } of mix) {
      total += ((ingredient[key] ?? 0) * percent) / 100;
    }
    analysis[key] = Math.round(total * 100) / 100;
  }

  const costPer100kg = result.result;
  const costPerKg = Math.round((costPer100kg / 100) * 100) / 100;

  return {
    feasible: true,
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
    nirsIngredientIds,
  };
}
