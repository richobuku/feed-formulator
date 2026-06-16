import { useState } from "react";
import { BrowserRouter, Routes, Route, NavLink, useLocation } from "react-router-dom";
import Home from "./pages/Home.jsx";
import Ingredients from "./pages/Ingredients.jsx";
import Formulate from "./pages/Formulate.jsx";
import NirsUpload from "./pages/NirsUpload.jsx";
import FeedVerify from "./pages/FeedVerify.jsx";

const NAV_LINKS = [
  { to: "/", label: "Home", end: true },
  { to: "/ingredients", label: "Ingredients" },
  { to: "/formulate", label: "Formulate" },
  { to: "/nirs", label: "NIR Scan" },
  { to: "/verify", label: "Feed QC" },
];

function Navbar() {
  const [open, setOpen] = useState(false);
  const location = useLocation();

  const linkClass = ({ isActive }) =>
    `block px-3 py-2 rounded-md text-sm font-medium ${
      isActive ? "bg-green-700 text-white" : "text-green-900 hover:bg-green-100"
    }`;

  return (
    <header className="bg-white border-b border-green-200 sticky top-0 z-50">
      <div className="max-w-5xl mx-auto px-4 py-3 flex items-center justify-between">
        <NavLink to="/" className="text-base font-extrabold text-green-800 leading-tight" onClick={() => setOpen(false)}>
          Harvest Nutritious Feeds
        </NavLink>

        {/* Desktop nav */}
        <nav className="hidden sm:flex gap-1">
          {NAV_LINKS.map(({ to, label, end }) => (
            <NavLink key={to} to={to} className={linkClass} end={end}>
              {label}
            </NavLink>
          ))}
        </nav>

        {/* Hamburger button */}
        <button
          className="sm:hidden p-2 rounded-md text-green-800 hover:bg-green-100"
          onClick={() => setOpen((o) => !o)}
          aria-label="Toggle menu"
        >
          {open ? (
            <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          ) : (
            <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
            </svg>
          )}
        </button>
      </div>

      {/* Mobile dropdown */}
      {open && (
        <div className="sm:hidden border-t border-green-100 px-4 py-2 flex flex-col gap-1 bg-white">
          {NAV_LINKS.map(({ to, label, end }) => (
            <NavLink
              key={to}
              to={to}
              className={linkClass}
              end={end}
              onClick={() => setOpen(false)}
            >
              {label}
            </NavLink>
          ))}
        </div>
      )}
    </header>
  );
}

function App() {
  return (
    <BrowserRouter>
      <div className="min-h-screen bg-stone-50 text-stone-900">
        <Navbar />
        <main className="max-w-5xl mx-auto px-4 py-6">
          <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/ingredients" element={<Ingredients />} />
            <Route path="/formulate" element={<Formulate />} />
            <Route path="/nirs" element={<NirsUpload />} />
            <Route path="/verify" element={<FeedVerify />} />
          </Routes>
        </main>
        <footer className="text-center text-xs text-stone-400 py-6 px-4">
          Harvest Nutritious Feeds — least-cost feed formulation for farmers.
          Nutrient values are guideline figures; adjust prices for your local market.
        </footer>
      </div>
    </BrowserRouter>
  );
}

export default App;
