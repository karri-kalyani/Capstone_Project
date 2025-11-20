// frontend/src/pages/QuizPage.jsx
import React, { useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { fetchMcqsByBatch } from "../api/mcq";
import { calculateScore } from "../api/quiz";

function useQuery() {
  const { search } = useLocation();
  return useMemo(() => new URLSearchParams(search), [search]);
}

// helper to get duration from URL or localStorage
function getDurationMinutes(query) {
  const fromUrl = query ? Number(query.get("mins")) : NaN;
  if (Number.isFinite(fromUrl) && fromUrl > 0) return fromUrl;

  const stored = localStorage.getItem("quiz_duration_minutes");
  const n = stored ? Number(stored) : NaN;
  if (Number.isFinite(n) && n > 0) return n;

  return 5; // default
}

export default function QuizPage() {
  const query = useQuery();
  const navigate = useNavigate();
  const batch =
    query.get("batch") || localStorage.getItem("latest_batch_id") || "";

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [mcqs, setMcqs] = useState([]);
  const [answers, setAnswers] = useState({});
  const [submitted, setSubmitted] = useState(false);
  const [warning, setWarning] = useState("");
  const [busyScore, setBusyScore] = useState(false);

  const initialMinutes = getDurationMinutes(query);
  const [timeLeft, setTimeLeft] = useState(initialMinutes * 60);
  const timerRef = useRef(null);

  // load MCQs
  useEffect(() => {
    let mounted = true;
    (async () => {
      if (!batch) {
        setLoading(false);
        setError("No batch selected. Please upload a file first.");
        return;
      }
      try {
        setLoading(true);
        const items = await fetchMcqsByBatch(batch);
        if (mounted) {
          setMcqs(items || []);
          setAnswers({});
          setSubmitted(false);
          setWarning("");

          const mins = getDurationMinutes(query);
          setTimeLeft(mins * 60); // reset based on selected duration
        }
      } catch (e) {
        if (mounted) {
          const raw =
            e?.response?.data?.detail ?? e?.message ?? "Failed to load MCQs";
          setError(typeof raw === "string" ? raw : JSON.stringify(raw));
        }
      } finally {
        if (mounted) setLoading(false);
      }
    })();
    return () => {
      mounted = false;
    };
  }, [batch, query]);

  // TIMER: auto-submit when time finishes (even if not all answered)
  useEffect(() => {
    if (submitted || mcqs.length === 0) return;

    if (timerRef.current) {
      clearInterval(timerRef.current);
    }

    timerRef.current = setInterval(() => {
      setTimeLeft((prev) => {
        if (prev <= 1) {
          clearInterval(timerRef.current);
          timerRef.current = null;
          if (!submitted) {
            setSubmitted(true);
            setWarning(
              "⏰ Time is up! Unanswered questions are counted as incorrect."
            );
          }
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => {
      if (timerRef.current) {
        clearInterval(timerRef.current);
        timerRef.current = null;
      }
    };
  }, [submitted, mcqs.length]);

  const formatTime = (seconds) => {
    const m = Math.floor(seconds / 60);
    const s = seconds % 60;
    return `${m}:${s < 10 ? "0" + s : s}`;
  };

  const onSelect = (qIndex, option) => {
    if (submitted) return;
    setAnswers((prev) => ({ ...prev, [qIndex]: option }));
    setWarning("");
  };

  const buildAnswersMap = () => {
    const map = {};
    Object.keys(answers).forEach((k) => (map[k] = answers[k]));
    return map;
  };

  const onSubmit = () => {
    if (submitted) return;

    if (mcqs.length === 0) {
      setWarning("No questions to submit.");
      return;
    }
    const unanswered = mcqs.filter((_, idx) => !answers[idx]).length;
    if (unanswered > 0) {
      setWarning(
        `Please complete all ${mcqs.length} questions before submitting.`
      );
      return;
    }

    setSubmitted(true);
    setWarning("");
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
  };

  const onViewResults = async () => {
    try {
      setBusyScore(true);

      const clientScore = {
        correct: mcqs.reduce(
          (acc, q, i) => acc + (answers[i] === q?.answer ? 1 : 0),
          0
        ),
        total: mcqs.length,
      };

      const payload = {
        answersMap: buildAnswersMap(),
        batchId: batch,
      };

      const result = await calculateScore(payload);

      navigate("/result", {
        state: { result, batchId: batch, clientScore },
      });
    } catch (e) {
      const raw = e?.response?.data?.detail ?? e?.message ?? e;
      const msg = typeof raw === "string" ? raw : JSON.stringify(raw);
      alert(msg);
      console.error("calculateScore error:", e);
    } finally {
      setBusyScore(false);
    }
  };

  const answeredCount = Object.keys(answers).length;
  const progress =
    mcqs.length > 0 ? Math.round((answeredCount / mcqs.length) * 100) : 0;

  if (loading) {
    return (
      <div style={{ maxWidth: 760, margin: "24px auto" }}>
        Loading questions…
      </div>
    );
  }

  if (error) {
    return (
      <div style={{ maxWidth: 760, margin: "24px auto", color: "crimson" }}>
        {error}{" "}
        <button
          onClick={() => navigate("/upload")}
          style={{
            marginLeft: 8,
            height: 32,
            background: "#2563eb",
            color: "white",
            border: "none",
            borderRadius: 6,
            cursor: "pointer",
            fontWeight: 600,
          }}
        >
          Upload new file
        </button>
      </div>
    );
  }

  return (
    <div style={{ maxWidth: 900, margin: "24px auto", padding: "0 16px" }}>
      {/* Header with timer */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          marginBottom: 12,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <h2 style={{ margin: 0 }}>Quiz</h2>
          <span style={{ opacity: 0.7 }}>Batch: {batch.slice(0, 8)}…</span>
        </div>
        <div style={{ fontWeight: 600 }}>
          ⏱ Time left:{" "}
          <span
            style={{ color: timeLeft < 60 ? "red" : "#2563eb", fontSize: 16 }}
          >
            {formatTime(timeLeft)}
          </span>
        </div>
      </div>

      {/* Progress bar */}
      <div style={{ marginBottom: 16 }}>
        <div
          style={{
            height: 10,
            background: "#e5e7eb",
            borderRadius: 8,
            overflow: "hidden",
          }}
        >
          <div
            style={{
              width: `${progress}%`,
              background: "#16a34a",
              height: "100%",
              transition: "width 0.3s ease",
            }}
          />
        </div>
        <p style={{ textAlign: "right", fontSize: 14, marginTop: 4 }}>
          {answeredCount}/{mcqs.length} answered
        </p>
      </div>

      {/* warning */}
      {warning && (
        <div
          style={{
            background: "#fef2f2",
            border: "1px solid #fca5a5",
            color: "#b91c1c",
            padding: "10px 14px",
            borderRadius: 8,
            marginBottom: 16,
            fontWeight: 600,
          }}
        >
          {warning}
        </div>
      )}

      {/* MCQ list */}
      <div style={{ display: "grid", gap: 16 }}>
        {mcqs.map((q, idx) => {
          const opts = (q.options || []).filter(Boolean);
          const selected = answers[idx];

          return (
            <div
              key={idx}
              style={{
                background: "#fff",
                border: "1px solid #ececec",
                borderRadius: 12,
                padding: 16,
                boxShadow: "0 2px 10px rgba(0,0,0,0.04)",
              }}
            >
              <div style={{ fontWeight: 700, marginBottom: 10 }}>
                Q{idx + 1}/{mcqs.length}: {q.question}
              </div>

              <div style={{ display: "grid", gap: 8 }}>
                {opts.map((opt, oIdx) => {
                  const isSelected = selected === opt;
                  const isCorrect = submitted && q.answer === opt;
                  const isWrong = submitted && isSelected && q.answer !== opt;

                  return (
                    <label
                      key={oIdx}
                      style={{
                        border: "1px solid #e6e6e6",
                        borderRadius: 10,
                        padding: "10px 12px",
                        cursor: submitted ? "default" : "pointer",
                        background: isCorrect
                          ? "#dcfce7"
                          : isWrong
                          ? "#fee2e2"
                          : isSelected
                          ? "#e0f2fe"
                          : "#fff",
                        transition: "0.2s",
                      }}
                    >
                      <input
                        type="radio"
                        name={`q-${idx}`}
                        value={opt}
                        checked={!!isSelected}
                        disabled={submitted}
                        onChange={() => onSelect(idx, opt)}
                        style={{ marginRight: 8 }}
                      />
                      {opt}
                    </label>
                  );
                })}
              </div>

              {submitted && q.explanation && (
                <div
                  style={{
                    marginTop: 10,
                    padding: "10px 12px",
                    background: "#f9fafb",
                    border: "1px solid #eee",
                    borderRadius: 8,
                    color: "#374151",
                  }}
                >
                  <strong>Explanation:</strong> {q.explanation}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* actions */}
      <div style={{ display: "flex", gap: 12, marginTop: 20 }}>
        {!submitted ? (
          <button
            onClick={onSubmit}
            style={{
              height: 42,
              background: "#16a34a",
              color: "white",
              border: "none",
              borderRadius: 10,
              cursor: "pointer",
              fontWeight: 700,
              padding: "0 16px",
            }}
          >
            Submit (show answers)
          </button>
        ) : (
          <>
            <button
              onClick={() => {
                setSubmitted(false);
                setWarning("");
                setAnswers({});
                const mins = getDurationMinutes(query);
                setTimeLeft(mins * 60);
                window.scrollTo({ top: 0, behavior: "smooth" });
              }}
              style={{
                height: 42,
                background: "#facc15",
                color: "#111",
                border: "none",
                borderRadius: 10,
                cursor: "pointer",
                fontWeight: 700,
                padding: "0 16px",
              }}
            >
              Try Again
            </button>

            <button
              onClick={onViewResults}
              disabled={busyScore}
              style={{
                height: 42,
                background: busyScore ? "#7da7ff" : "#2563eb",
                color: "white",
                border: "none",
                borderRadius: 10,
                cursor: busyScore ? "not-allowed" : "pointer",
                fontWeight: 700,
                padding: "0 16px",
              }}
            >
              {busyScore ? "Scoring…" : "View Results"}
            </button>

            <button
              onClick={() => navigate("/upload")}
              style={{
                height: 42,
                background: "#111827",
                color: "white",
                border: "none",
                borderRadius: 10,
                cursor: "pointer",
                fontWeight: 700,
                padding: "0 16px",
              }}
            >
              Upload another file
            </button>
          </>
        )}
      </div>
    </div>
  );
}
