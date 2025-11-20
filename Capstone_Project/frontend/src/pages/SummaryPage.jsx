// frontend/src/pages/SummaryPage.jsx
import React, { useState, useRef } from "react";
import { uploadAndSummarize } from "../api/ingest";

export default function SummaryPage() {
  const [file, setFile] = useState(null);
  const [topic, setTopic] = useState("");
  const [busy, setBusy] = useState(false);
  const [summary, setSummary] = useState("");
  const [msg, setMsg] = useState("");
  const fileInputRef = useRef(null);

  const handleFile = (f) => {
    if (!f) return;
    const ok =
      f.name.toLowerCase().endsWith(".pdf") ||
      f.name.toLowerCase().endsWith(".doc") ||
      f.name.toLowerCase().endsWith(".docx");

    if (!ok) {
      setMsg("Only .pdf, .doc, or .docx files are supported.");
      setFile(null);
      return;
    }

    setMsg("");
    setFile(f);
  };

  const handleGenerateSummary = async () => {
    if (!file) {
      setMsg("Please choose a PDF or DOCX file.");
      return;
    }
    try {
      setBusy(true);
      setMsg("⏳ Generating summary, please wait…");
      setSummary("");

      const res = await uploadAndSummarize(file, { topic });
      setSummary(res?.summary || "");
      setMsg("✅ Summary generated.");
    } catch (e) {
      setMsg(
        e?.response?.data?.detail || e.message || "Failed to generate summary"
      );
    } finally {
      setBusy(false);
    }
  };

  const isError = msg && !msg.startsWith("✅") && !msg.startsWith("⏳");

  return (
    <div style={{ maxWidth: 900, margin: "28px auto", padding: "0 16px" }}>
      <div
        style={{
          display: "grid",
          gap: 16,
          background: "white",
          borderRadius: 14,
          padding: 24,
          boxShadow: "0 8px 24px rgba(0,0,0,0.08)",
          border: "1px solid #e5e7eb",
        }}
      >
        <h2 style={{ margin: 0 }}>Generate Summary / Short Notes</h2>

        {/* Drop zone */}
        <div
          onClick={() => fileInputRef.current?.click()}
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            handleFile(e.dataTransfer.files?.[0]);
          }}
          style={{
            border: "2px dashed #cbd5e1",
            borderRadius: 12,
            padding: 28,
            textAlign: "center",
            background: "#f8fafc",
            cursor: "pointer",
          }}
        >
          <div style={{ fontWeight: 600, marginBottom: 6 }}>
            {file ? "File selected:" : "Drag & drop file here"}
          </div>
          <div style={{ opacity: 0.8 }}>
            {file ? (
              <>
                <strong>{file.name}</strong>
                {file.size
                  ? ` • ${(file.size / 1024 / 1024).toFixed(2)} MB`
                  : null}
              </>
            ) : (
              "or click to browse"
            )}
          </div>
          <input
            ref={fileInputRef}
            type="file"
            accept=".pdf,.doc,.docx"
            onChange={(e) => handleFile(e.target.files?.[0] || null)}
            style={{ display: "none" }}
            disabled={busy}
          />
        </div>

        {/* Topic (optional) */}
        <input
          type="text"
          placeholder="(Optional) Focus topic, e.g. 'Electricity'"
          value={topic}
          disabled={busy}
          onChange={(e) => setTopic(e.target.value)}
          style={{
            height: 40,
            borderRadius: 10,
            border: "1px solid #e5e7eb",
            padding: "0 12px",
          }}
        />

        {/* Generate Summary button */}
        <button
          onClick={handleGenerateSummary}
          disabled={busy}
          style={{
            height: 44,
            background: busy ? "#7da7ff" : "#2563eb",
            color: "white",
            border: "none",
            borderRadius: 9999,
            cursor: busy ? "not-allowed" : "pointer",
            fontWeight: 600,
          }}
        >
          {busy ? "Generating summary…" : "Generate Summary"}
        </button>

        {/* Status message */}
        {msg && (
          <div
            style={{
              marginTop: 4,
              fontSize: 14,
              color: isError
                ? "#b91c1c"
                : msg.startsWith("⏳")
                ? "#0f172a"
                : "#15803d",
            }}
          >
            {msg}
          </div>
        )}

        {/* Summary result */}
        {summary && (
          <div
            style={{
              marginTop: 12,
              padding: 16,
              background: "#f9fafb",
              borderRadius: 10,
              border: "1px solid #e5e7eb",
              whiteSpace: "pre-wrap",
              textAlign: "left",
            }}
          >
            {summary}
          </div>
        )}
      </div>
    </div>
  );
}
