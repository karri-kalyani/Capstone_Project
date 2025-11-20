import React, { useMemo, useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { PieChart, Pie, Cell, Legend, Tooltip } from "recharts";
import { saveResult, fetchHistory } from "../api/results";

const COLORS = ["#22c55e", "#ef4444"]; // green, red
const CURRENT_ATTEMPT_KEY = "smartquiz_current_attempt";

// Simple helper so each browser has a stable pseudo-user id.
function getOrCreateUserId() {
  const KEY = "smartquiz_user_id";
  const existing = window.localStorage.getItem(KEY);
  if (existing) return existing;

  const generated = `user-${Math.random().toString(36).slice(2)}`;
  window.localStorage.setItem(KEY, generated);
  return generated;
}

export default function ResultPage() {
  const { state } = useLocation();
  const navigate = useNavigate();

  // from QuizPage navigate(... { state: { result, clientScore, batchId } })
  const backend = state?.result;
  const client = state?.clientScore;
  const batchId =
    state?.batchId || window.localStorage.getItem("latest_batch_id") || "";

  // Prefer backend numbers; fallback to client numbers; ensure valid numbers.
  const { score, total } = useMemo(() => {
    const bScore = typeof backend?.score === "number" ? backend.score : null;
    const bTotal = typeof backend?.total === "number" ? backend.total : null;

    if (bScore !== null && bTotal && bTotal > 0) {
      return { score: bScore, total: bTotal };
    }

    const cScore = typeof client?.score === "number" ? client.score : null;
    const cTotal = typeof client?.total === "number" ? client.total : null;

    if (cScore !== null && cTotal && cTotal > 0) {
      return { score: cScore, total: cTotal };
    }

    // Fallback when nothing is available.
    return {
      score: 0,
      total: bTotal || cTotal || 0,
    };
  }, [backend, client]);

  const correct = Math.max(0, Math.min(score, total || 0));
  const wrong = Math.max(0, (total || 0) - correct);

  const pieData = useMemo(
    () => [
      { name: "Correct", value: correct },
      { name: "Wrong", value: wrong },
    ],
    [correct, wrong]
  );

  // ---------------- History state & filters ----------------
  const [userId] = useState(() => getOrCreateUserId());
  const [history, setHistory] = useState([]);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [historyError, setHistoryError] = useState("");

  // filter: "all" | "today" | "week" | "month"
  const [filter, setFilter] = useState("all");
  // reloadKey gets bumped whenever a *new* attempt is saved
  const [reloadKey, setReloadKey] = useState(0);

  // Save the latest attempt ONCE (no duplicates on refresh)
  useEffect(() => {
    if (!total) return; // nothing to store / fetch yet

    const run = async () => {
      try {
        let stored = null;
        try {
          const raw = window.localStorage.getItem(CURRENT_ATTEMPT_KEY);
          stored = raw ? JSON.parse(raw) : null;
        } catch {
          stored = null;
        }

        const isSameAttempt =
          stored &&
          stored.userId === userId &&
          stored.score === correct &&
          stored.total === total &&
          (stored.batchId || "") === (batchId || "") &&
          stored.saved === true;

        // Only save if this attempt hasn't been saved yet
        if (!isSameAttempt) {
          await saveResult({
            user: userId,
            score: correct,
            total,
            batchId,
          });

          const payloadToStore = {
            userId,
            score: correct,
            total,
            batchId: batchId || "",
            saved: true,
          };

          try {
            window.localStorage.setItem(
              CURRENT_ATTEMPT_KEY,
              JSON.stringify(payloadToStore)
            );
          } catch {
            // ignore localStorage errors
          }

          // Trigger a reload of history
          setReloadKey((prev) => prev + 1);
        }
      } catch (err) {
        console.error("Error saving result", err);
        // We still want to allow viewing existing history even if save fails
      }
    };

    run();
  }, [userId, correct, total, batchId]);

  // Fetch history whenever:
  //  - user changes (practically never)
  //  - filter changes (Today / This week / This month)
  //  - reloadKey changes (new attempt saved)
  useEffect(() => {
    if (!userId) return;

    const loadHistory = async () => {
      setLoadingHistory(true);
      setHistoryError("");

      try {
        const items = await fetchHistory(userId, {
          limit: 10,
          period: filter, // "all" | "today" | "week" | "month"
        });
        setHistory(Array.isArray(items) ? items : []);
      } catch (err) {
        console.error("History error", err);
        setHistoryError("Unable to load result history right now.");
      } finally {
        setLoadingHistory(false);
      }
    };

    loadHistory();
  }, [userId, filter, reloadKey]);

  const percentage =
    total && total > 0 ? Math.round((correct / total) * 100) : 0;

  const clearCurrentAttempt = () => {
    try {
      window.localStorage.removeItem(CURRENT_ATTEMPT_KEY);
    } catch {
      // ignore
    }
  };

  const filterOptions = [
    { key: "all", label: "All" },
    { key: "today", label: "Today" },
    { key: "week", label: "This Week" },
    { key: "month", label: "This Month" },
  ];

  return (
    <div
      style={{
        minHeight: "100vh",
        backgroundColor: "#f3f4f6",
        display: "flex",
        flexDirection: "column",
      }}
    >
      {/* Top bar - same title */}
      <header
        style={{
          backgroundColor: "#2563eb",
          color: "white",
          padding: "16px 32px",
          fontSize: 24,
          fontWeight: 700,
        }}
      >
        SmartQuiz Results
      </header>

      <div
        style={{
          flex: 1,
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "flex-start",
          padding: "40px 16px",
        }}
      >
        <div
          style={{
            backgroundColor: "white",
            borderRadius: 12,
            boxShadow: "0 10px 30px rgba(15, 23, 42, 0.12)",
            padding: 32,
            maxWidth: 900,
            width: "100%",
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            gap: 32,
          }}
        >
          {/* Heading + score summary */}
          <div style={{ textAlign: "center" }}>
            <h2 style={{ margin: 0, fontSize: 28, fontWeight: 700 }}>
              Your Quiz Results
            </h2>
            <p
              style={{
                marginTop: 12,
                marginBottom: 0,
                fontSize: 20,
                fontWeight: 600,
              }}
            >
              Score: {correct} / {total}
              {total ? `  (${percentage}% correct)` : ""}
            </p>
          </div>

          {/* Chart + history layout */}
          <div
            style={{
              width: "100%",
              display: "flex",
              flexDirection: "row",
              flexWrap: "wrap",
              justifyContent: "center",
              gap: 32,
            }}
          >
            {/* Pie chart */}
            <div
              style={{
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <PieChart width={280} height={260}>
                <Pie
                  data={pieData}
                  cx="50%"
                  cy="50%"
                  labelLine={false}
                  outerRadius={100}
                  dataKey="value"
                >
                  {pieData.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={COLORS[index]} />
                  ))}
                </Pie>
                <Tooltip />
                <Legend verticalAlign="bottom" height={32} />
              </PieChart>
            </div>

            {/* History panel – beside/below the pie chart */}
            <div
              style={{
                minWidth: 260,
                maxWidth: 360,
                flex: 1,
              }}
            >
              <h3
                style={{
                  marginTop: 0,
                  marginBottom: 8,
                  fontSize: 18,
                  fontWeight: 700,
                  textAlign: "left",
                }}
              >
                Your Recent Attempts
              </h3>

              {/* Filter buttons */}
              <div
                style={{
                  display: "flex",
                  flexWrap: "wrap",
                  gap: 8,
                  marginBottom: 8,
                }}
              >
                {filterOptions.map((opt) => {
                  const isActive = filter === opt.key;
                  return (
                    <button
                      key={opt.key}
                      type="button"
                      onClick={() => setFilter(opt.key)}
                      style={{
                        padding: "6px 12px",
                        borderRadius: 9999,
                        border: isActive ? "none" : "1px solid #d1d5db",
                        backgroundColor: isActive ? "#2563eb" : "white",
                        color: isActive ? "white" : "#374151",
                        fontSize: 12,
                        fontWeight: 600,
                        cursor: "pointer",
                      }}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>

              {loadingHistory && (
                <p style={{ fontSize: 14, color: "#6b7280" }}>
                  Loading history…
                </p>
              )}

              {historyError && (
                <p style={{ fontSize: 14, color: "#b91c1c" }}>{historyError}</p>
              )}

              {!loadingHistory && !historyError && history.length === 0 && (
                <p style={{ fontSize: 14, color: "#6b7280" }}>
                  No attempts found for this period.
                </p>
              )}

              {!loadingHistory && history.length > 0 && (
                <div
                  style={{
                    border: "1px solid #e5e7eb",
                    borderRadius: 8,
                    maxHeight: 260,
                    overflowY: "auto",
                  }}
                >
                  <table
                    style={{
                      width: "100%",
                      borderCollapse: "collapse",
                      fontSize: 13,
                    }}
                  >
                    <thead>
                      <tr
                        style={{
                          backgroundColor: "#f9fafb",
                          textAlign: "left",
                        }}
                      >
                        <th style={{ padding: "8px 10px" }}>Attempt</th>
                        <th style={{ padding: "8px 10px" }}>Score</th>
                        <th style={{ padding: "8px 10px" }}>Date</th>
                      </tr>
                    </thead>
                    <tbody>
                      {history.map((item, index) => {
                        const attemptScore = item?.score ?? 0;
                        const attemptTotal = item?.total ?? 0;
                        const pct =
                          attemptTotal > 0
                            ? Math.round(
                                (attemptScore / attemptTotal) * 100
                              )
                            : 0;
                        const dt = item?.created_at
                          ? new Date(item.created_at)
                          : null;
                        const dateLabel = dt ? dt.toLocaleString() : "—";

                        return (
                          <tr
                            key={item.id || index}
                            style={{
                              borderTop: "1px solid #e5e7eb",
                            }}
                          >
                            <td style={{ padding: "6px 10px" }}>
                              #{history.length - index}
                            </td>
                            <td style={{ padding: "6px 10px" }}>
                              {attemptScore}/{attemptTotal} ({pct}%)
                            </td>
                            <td
                              style={{
                                padding: "6px 10px",
                                whiteSpace: "nowrap",
                              }}
                            >
                              {dateLabel}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>

          {/* Action buttons - same behaviour as before */}
          <div
            style={{
              display: "flex",
              flexDirection: "row",
              justifyContent: "center",
              gap: 16,
              marginTop: 8,
            }}
          >
            <button
              onClick={() => {
                clearCurrentAttempt();
                navigate("/quiz");
              }}
              style={{
                backgroundColor: "#22c55e",
                color: "white",
                border: "none",
                borderRadius: 8,
                padding: "10px 20px",
                cursor: "pointer",
                fontWeight: 600,
              }}
            >
              Retake Quiz
            </button>

            <button
              onClick={() => {
                clearCurrentAttempt();
                navigate("/upload");
              }}
              style={{
                backgroundColor: "#2563eb",
                color: "white",
                border: "none",
                borderRadius: 8,
                padding: "10px 20px",
                cursor: "pointer",
                fontWeight: 600,
              }}
            >
              Upload Another File
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
