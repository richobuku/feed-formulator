import { useCallback, useEffect, useState } from "react";

const STORAGE_KEY = "ff_nirs_batches";

export function useNirsBatches() {
  const [batches, setBatches] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "[]");
    } catch {
      return [];
    }
  });

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(batches));
  }, [batches]);

  const saveBatch = useCallback((parsedResult) => {
    const id = `nirs_${Date.now()}`;
    const batch = { id, savedAt: new Date().toISOString(), ...parsedResult };
    setBatches((prev) => [batch, ...prev]);
    return id;
  }, []);

  const removeBatch = useCallback((id) => {
    setBatches((prev) => prev.filter((b) => b.id !== id));
  }, []);

  // Returns the most recent batch for a given ingredient ID
  const getBatchForIngredient = useCallback(
    (ingredientId) =>
      batches.find((b) => b.suggestedIngredientId === ingredientId) ?? null,
    [batches]
  );

  return { batches, saveBatch, removeBatch, getBatchForIngredient };
}
