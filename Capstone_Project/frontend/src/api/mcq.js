import client from "./client";

// Fetch all MCQs (for debugging or listing)
export const fetchAllMcqs = async () => {
  const { data } = await client.get("/mcq/all");
  return data.mcqs || [];
};

// Add new MCQ manually
export const addMcq = async (mcq) => {
  const { data } = await client.post("/mcq/add", mcq);
  return data;
};

// Fetch MCQs by batch ID (used in QuizPage)
export const fetchMcqsByBatch = async (batchId) => {
  const { data } = await client.get(`/mcq/by-batch/${batchId}`);
  return data.items || [];
};
