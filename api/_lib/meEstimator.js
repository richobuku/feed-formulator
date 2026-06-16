/**
 * Estimate metabolisable energy (ME) for poultry from proximate analysis.
 *
 * Two equations, applied in order of preference:
 *   1. Janssen (1989) — compound feeds, requires starch
 *      ME = 3951 - 54.4×CF + 36.6×starch + 21.4×fat   (kcal/kg as-fed, corrected for moisture)
 *   2. Proximate equation (Sibbald-type) — when starch not available
 *      NFE = 100 - moisture - ash - cp - fat - cf
 *      ME = 37.2×cp + 81.8×fat + 35.5×NFE - 34.8×cf
 *
 * Returns null when insufficient data.
 */
export function estimateME({ cp, fat, cf, starch, moisture, ash }) {
  if (starch != null && fat != null && cf != null && moisture != null) {
    // Janssen 1989 — adjust for as-fed moisture
    const dryBase = 3951 - 54.4 * cf + 36.6 * starch + 21.4 * fat;
    const me = dryBase * ((100 - (moisture ?? 0)) / 100);
    return Math.round(me);
  }

  if (cp != null && fat != null && cf != null && moisture != null && ash != null) {
    const nfe = 100 - moisture - ash - cp - fat - cf;
    if (nfe < 0) return null;
    const me = 37.2 * cp + 81.8 * fat + 35.5 * nfe - 34.8 * cf;
    return Math.round(me);
  }

  return null;
}
