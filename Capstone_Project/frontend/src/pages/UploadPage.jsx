// frontend/src/pages/UploadPage.jsx
import React, { useState, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { uploadAndGenerate } from "../api/ingest";

export default function UploadPage() {
  const [file, setFile] = useState(null);
  const [topic, setTopic] = useState("");       // used to focus on chapter/topic
  const [num, setNum] = useState(10);           // number of MCQs
  const [duration, setDuration] = useState(10); // quiz time in minutes
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const fileInputRef = useRef(null);
  const navigate = useNavigate();

  const handleFile = (f) => {
    if (!f) return;

    const name = f.name.toLowerCase();
    const ok =
      name.endsWith(".pdf") ||
      name.endsWith(".doc") ||
      name.endsWith(".docx");

    if (!ok) {
      setMsg("Only .pdf, .doc, or .docx files are supported.");
      setFile(null);
      return;
    }

    setMsg("");
    setFile(f);
  };

  const handleUpload = async () => {
    if (!file) {
      setMsg("Please choose a PDF or DOCX file.");
      return;
    }

    try {
      setBusy(true);
      setMsg("⏳ Generating MCQs, please wait…");

      const res = await uploadAndGenerate(file, { topic, num });
      const batchId = res?.batch_id;

      setMsg(`✅ Success: ${res?.count ?? 0} MCQs saved.`);

      try {
        window.localStorage.setItem(
          "quiz_duration_minutes",
          String(duration || 10)
        );
      } catch {
        // ignore localStorage issues
      }

      if (batchId) {
        localStorage.setItem("latest_batch_id", batchId);
        navigate(`/quiz?batch=${encodeURIComponent(batchId)}`);
      }
    } catch (e) {
      setMsg(e?.response?.data?.detail || e.message || "Upload failed");
    } finally {
      setBusy(false);
    }
  };

  const isError =
    msg &&
    !msg.startsWith("✅") &&
    !msg.startsWith("⏳");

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
        <h2 style={{ margin: 0 }}>Upload source (PDF or DOCX)</h2>

        {/* Drag & drop / click upload area */}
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

        {/* Form controls */}
        <div style={{ display: "grid", gap: 10 }}>
          {/* Topic input */}
          <input
            type="text"
            placeholder="(Optional) Topic or chapter, e.g., 'Electricity'"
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
          <div style={{ fontSize: 12, opacity: 0.7 }}>
            If you leave this blank, MCQs will be generated from the whole PDF.
            If you type a topic/chapter name, the AI will focus on that part.
          </div>

          {/* Number of questions */}
          <input
            type="number"
            min={1}
            max={25}
            value={num}
            disabled={busy}
            onChange={(e) => setNum(Number(e.target.value))}
            style={{
              height: 40,
              borderRadius: 10,
              border: "1px solid #e5e7eb",
              padding: "0 12px",
            }}
          />

          {/* Duration dropdown */}
          <select
            value={duration}
            disabled={busy}
            onChange={(e) => setDuration(Number(e.target.value))}
            style={{
              height: 40,
              borderRadius: 10,
              border: "1px solid #e5e7eb",
              padding: "0 12px",
            }}
          >
            {[5, 10, 15, 20, 30].map((m) => (
              <option key={m} value={m}>
                {m} minutes
              </option>
            ))}
          </select>

          {/* Submit button */}
          <button
            onClick={handleUpload}
            disabled={busy}
            style={{
              height: 44,
              background: busy ? "#7da7ff" : "#2563eb",
              color: "white",
              border: "none",
              borderRadius: 9999,
              cursor: busy ? "not-allowed" : "pointer",
              fontWeight: 600,
              marginTop: 4,
            }}
          >
            {busy ? "Generating MCQs…" : "Generate MCQs"}
          </button>
        </div>

        {/* Status message */}
        {msg && (
          <div
            style={{
              marginTop: 8,
              fontSize: 14,
              fontWeight: 600,
              color: isError
                ? "#b91c1c"
                : msg.startsWith("✅")
                ? "#15803d"
                : "#0f172a",
            }}
          >
            {msg}
          </div>
        )}
      </div>
    </div>
  );
}
