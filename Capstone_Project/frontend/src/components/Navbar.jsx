// frontend/src/components/Navbar.jsx
import React from "react";
import { NavLink } from "react-router-dom";

export default function Navbar() {
  const linkStyle = ({ isActive }) => ({
    padding: "8px 16px",
    borderRadius: 9999,
    textDecoration: "none",
    fontSize: 14,
    fontWeight: 500,
    color: isActive ? "#0f172a" : "#475569",
    backgroundColor: isActive ? "#e5edff" : "transparent",
    border: isActive ? "1px solid #2563eb" : "1px solid transparent",
    transition: "background-color 0.15s, color 0.15s, border-color 0.15s",
  });

  return (
    <header
      style={{
        position: "sticky",
        top: 0,
        zIndex: 20,
        background: "white",
        borderBottom: "1px solid #e5e7eb",
      }}
    >
      <div
        style={{
          maxWidth: 1100,
          margin: "0 auto",
          padding: "10px 24px",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 24,
        }}
      >
        {/* Logo / title */}
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <div
            style={{
              width: 32,
              height: 32,
              borderRadius: 9999,
              background:
                "linear-gradient(135deg, #2563eb 0%, #4f46e5 50%, #22c55e 100%)",
            }}
          />
          <div style={{ lineHeight: 1.1 }}>
            <div style={{ fontWeight: 700, fontSize: 16 }}>
             SmartQuiz
            </div>
            <div style={{ fontSize: 11, color: "#6b7280" }}>
              Generate MCQs &amp; short notes from your PDFs
            </div>
          </div>
        </div>

        {/* Nav links */}
        <nav style={{ display: "flex", gap: 8 }}>
          <NavLink to="/upload" end style={linkStyle}>
            Upload MCQs
          </NavLink>
          <NavLink to="/quiz" style={linkStyle}>
            Quiz
          </NavLink>
          <NavLink to="/summary" style={linkStyle}>
            Summary
          </NavLink>
          <NavLink to="/result" style={linkStyle}>
            Results
          </NavLink>
        </nav>
      </div>
    </header>
  );
}
