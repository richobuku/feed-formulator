import { BrowserRouter, Routes, Route, NavLink } from "react-router-dom";
import Home from "./pages/Home.jsx";
import Ingredients from "./pages/Ingredients.jsx";
import Formulate from "./pages/Formulate.jsx";
import NirsUpload from "./pages/NirsUpload.jsx";
import FeedVerify from "./pages/FeedVerify.jsx";

function Navbar() {
  const linkClass = ({ isActive }) =>
    `px-3 py-2 rounded-md text-sm font-medium ${
      isActive ? "bg-green-700 text-white" : "text-green-900 hover:bg-green-100"
    }`;

  return (
    <header className="bg-white border-b border-green-200">
      <div className="max-w-5xl mx-auto px-4 py-3 flex items-center justify-between">
        <NavLink to="/" className="text-lg font-bold text-green-800">
          Feed Formulator
        </NavLink>
        <nav className="flex gap-1 flex-wrap">
          <NavLink to="/" className={linkClass} end>
            Home
          </NavLink>
          <NavLink to="/ingredients" className={linkClass}>
            Ingredients
          </NavLink>
          <NavLink to="/formulate" className={linkClass}>
            Formulate
          </NavLink>
          <NavLink to="/nirs" className={linkClass}>
            NIR Scan
          </NavLink>
          <NavLink to="/verify" className={linkClass}>
            Feed QC
          </NavLink>
        </nav>
      </div>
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
        <footer className="text-center text-xs text-stone-400 py-6">
          Feed Formulator — least-cost feed formulation for farmers. Nutrient values are
          guideline figures and should be adjusted for local ingredient quality.
        </footer>
      </div>
    </BrowserRouter>
  );
}

export default App;
