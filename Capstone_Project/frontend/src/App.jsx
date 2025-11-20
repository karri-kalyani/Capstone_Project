// frontend/src/App.jsx
import React from "react";
import { Outlet } from "react-router-dom";
import Navbar from "./components/Navbar";

export default function App() {
  return (
    <div style={{ minHeight: "100vh", background: "#f3f4f6" }}>
      <Navbar />
      <main style={{ paddingTop: 12 }}>
        {/* All pages (Upload, Quiz, Summary, Result) render here */}
        <Outlet />
      </main>
    </div>
  );
}
