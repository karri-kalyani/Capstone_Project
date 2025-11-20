// frontend/src/api/ingest.js
import client from "./client";

// Generate MCQs from uploaded file
// options: { topic?: string, num?: number }
export const uploadAndGenerate = async (file, options = {}) => {
  const formData = new FormData();
  formData.append("file", file);

  if (options.topic && options.topic.trim()) {
    formData.append("topic", options.topic.trim());
  }

  // default: 10 questions
  const num = Number(options.num) || 10;
  formData.append("num", String(num));

  const { data } = await client.post("/ingest/upload", formData, {
    headers: {
      "Content-Type": "multipart/form-data",
    },
  });

  return data; // { batch_id, count, ... }
};

// Generate summary (short notes) from uploaded file
// options: { topic?: string }
export const uploadAndSummarize = async (file, options = {}) => {
  const formData = new FormData();
  formData.append("file", file);

  if (options.topic && options.topic.trim()) {
    formData.append("topic", options.topic.trim());
  }

  const { data } = await client.post("/ingest/summary", formData, {
    headers: {
      "Content-Type": "multipart/form-data",
    },
  });

  return data; // { batch_id, summary, ... }
};
