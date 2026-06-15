import { Link } from "react-router-dom";

export default function Home() {
  return (
    <div className="space-y-6">
      <div className="bg-white rounded-xl border border-stone-200 p-8 text-center">
        <h1 className="text-3xl font-bold text-green-800 mb-2">Feed Formulator</h1>
        <p className="text-stone-600 max-w-2xl mx-auto">
          Compare locally available feed ingredients by their scientifically established
          nutrient content, then build the cheapest possible feed that still meets your
          birds' nutrient needs — with clear, step-by-step mixing instructions.
        </p>
        <div className="mt-6 flex justify-center gap-4">
          <Link
            to="/ingredients"
            className="px-4 py-2 rounded-md bg-white border border-green-700 text-green-800 font-medium hover:bg-green-50"
          >
            Compare Ingredients
          </Link>
          <Link
            to="/formulate"
            className="px-4 py-2 rounded-md bg-green-700 text-white font-medium hover:bg-green-800"
          >
            Make a Formula
          </Link>
        </div>
      </div>

      <div className="grid sm:grid-cols-3 gap-4">
        <div className="bg-white rounded-xl border border-stone-200 p-5">
          <h2 className="font-semibold text-green-800 mb-1">1. Compare ingredients</h2>
          <p className="text-sm text-stone-600">
            See energy, protein, fibre, calcium, phosphorus and amino acid content for each
            ingredient, based on standard feed composition tables.
          </p>
        </div>
        <div className="bg-white rounded-xl border border-stone-200 p-5">
          <h2 className="font-semibold text-green-800 mb-1">2. Least-cost formulation</h2>
          <p className="text-sm text-stone-600">
            Pick what's available to you, enter your local prices, choose your bird's
            stage, and the solver finds the cheapest mix that meets the nutrient targets.
          </p>
        </div>
        <div className="bg-white rounded-xl border border-stone-200 p-5">
          <h2 className="font-semibold text-green-800 mb-1">3. Mix with confidence</h2>
          <p className="text-sm text-stone-600">
            Get a simple recipe in kilograms for your batch size, plus step-by-step
            instructions for mixing it correctly on the farm.
          </p>
        </div>
      </div>
    </div>
  );
}
