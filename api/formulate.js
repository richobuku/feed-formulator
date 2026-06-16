import { formulate } from "./_lib/formulationService.js";
import { buildMixingInstructions } from "./_lib/mixingInstructions.js";

export default function handler(req, res) {
  if (req.method !== "POST") {
    res.status(405).json({ error: "Method not allowed" });
    return;
  }

  const { ingredientIds, requirementId, prices, batchSizeKg, practicalMode, nirsOverrides } = req.body || {};

  if (!Array.isArray(ingredientIds) || ingredientIds.length === 0) {
    res.status(400).json({ error: "ingredientIds (non-empty array) is required" });
    return;
  }
  if (!requirementId) {
    res.status(400).json({ error: "requirementId is required" });
    return;
  }

  const batch = Number(batchSizeKg) > 0 ? Number(batchSizeKg) : 70;

  try {
    const result = formulate(ingredientIds, requirementId, prices || {}, {
      practicalMode: !!practicalMode,
      nirsOverrides: nirsOverrides || {},
    });

    if (!result.feasible) {
      res.status(200).json(result);
      return;
    }

    const { quantities, steps } = buildMixingInstructions(result.mix, batch);

    res.status(200).json({
      ...result,
      batchSizeKg: batch,
      totalCost: Math.round(result.costPerKg * batch * 100) / 100,
      quantities,
      mixingInstructions: steps,
    });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
}
