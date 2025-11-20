import React from "react";
import { useNavigate } from "react-router-dom";

export default function NotFound() {
  const navigate = useNavigate();
  return (
    <div style={{ textAlign: "center", marginTop: 80 }}>
      <h2>Oops — page not found</h2>
      <p>Try going back to the upload page.</p>
      <button
        onClick={() => navigate("/upload")}
        style={{
          background: "#2563eb",
          color: "white",
          border: "none",
          borderRadius: 8,
          padding: "10px 20px",
          cursor: "pointer",
          fontWeight: 600,
        }}
      >
        Go to Upload
      </button>
    </div>
  );
}
