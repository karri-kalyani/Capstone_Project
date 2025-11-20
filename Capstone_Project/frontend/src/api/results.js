import client from "./client";

/**
 * Save the latest quiz result for a user.
 */
export const saveResult = async ({ user, score, total, batchId }) => {
  const payload = {
    user,
    score,
    total,
    batch_id: batchId || null,
  };
  const { data } = await client.post("/results/", payload);
  return data;
};

/**
 * Fetch recent quiz attempts for the given user.
 *
 * options:
 *   - limit  (default 10)
 *   - period: "today" | "week" | "month" | "all"
 *   - startDate, endDate (optional manual override)
 */
export const fetchHistory = async (
  user,
  options = {}
) => {
  const { limit = 10, period = "all", startDate, endDate } = options;

  const params = new URLSearchParams();
  if (limit) params.append("limit", limit);

  // Use high-level period if not "all"
  if (period && period !== "all") {
    params.append("period", period);
  }

  // Manual date range still supported if you ever need it
  if (startDate) params.append("start_date", startDate);
  if (endDate) params.append("end_date", endDate);

  const query = params.toString();
  const url = `/results/${encodeURIComponent(user)}${query ? `?${query}` : ""}`;

  const { data } = await client.get(url);
  return data;
};
