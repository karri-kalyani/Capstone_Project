// frontend/src/api/quiz.js
import client from "./client";

export const calculateScore = async ({ answersMap, batchId }) => {
  const payload = {
    answers: answersMap,   
    answersMap,            
    batch_id: batchId,     
  };
  const { data } = await client.post("/quiz/calculate_score", payload);
  return data; // { score, total }
};
