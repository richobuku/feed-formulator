const SMALL_DOSE_THRESHOLD_KG = 1; // ingredients below this quantity per batch need pre-mixing

export function buildMixingInstructions(mix, batchSizeKg) {
  const withQty = mix.map((m) => ({
    ...m,
    kg: Math.round(((m.percent / 100) * batchSizeKg) * 1000) / 1000,
  }));

  const sorted = [...withQty].sort((a, b) => b.kg - a.kg);
  const major = sorted.filter((m) => m.kg >= SMALL_DOSE_THRESHOLD_KG);
  const minor = sorted.filter((m) => m.kg < SMALL_DOSE_THRESHOLD_KG);

  const steps = [];
  steps.push(
    `Weigh out each ingredient for a ${batchSizeKg}kg batch using the quantities in the table above.`
  );

  if (minor.length > 0) {
    const carrier = major[major.length - 1] || sorted[0];
    const minorNames = minor.map((m) => m.name).join(", ");
    steps.push(
      `Small-quantity ingredients (${minorNames}) are easy to miss when mixed directly into a big pile. ` +
        `Pre-mix them together first, then mix this small batch thoroughly into about 2-3kg of ${carrier?.name ?? "one of the larger ingredients"} ` +
        `to create a "pre-mix". This spreads them evenly through the whole batch.`
    );
  }

  steps.push(
    `Spread the largest ingredient (${sorted[0]?.name}) in a thin, even layer on a clean tarpaulin or concrete floor.`
  );

  for (const m of sorted.slice(1)) {
    if (minor.includes(m)) continue;
    steps.push(`Spread ${m.name} (${m.kg}kg) evenly on top of the previous layer.`);
  }

  if (minor.length > 0) {
    steps.push(`Sprinkle the pre-mix (from step 2) evenly over the top of all the layers.`);
  }

  steps.push(
    `Turn the whole pile over with a shovel from one end to the other, then back again. Repeat at least 4-6 times until the mixture has a uniform colour with no visible streaks or clumps.`
  );
  steps.push(
    `Store the finished feed in clean, dry sacks, off the ground, away from direct sunlight and moisture. Use within 2-3 weeks for best quality and to avoid mould.`
  );

  return { quantities: withQty.sort((a, b) => b.percent - a.percent), steps };
}
