
import axios from "axios";


const envBase = import.meta.env?.VITE_API_BASE_URL || "";
const baseURL =
  envBase && envBase.startsWith("http")
    ? envBase
    : "http://localhost:8000"; // fallback

console.log("Axios base URL:", baseURL); 

const client = axios.create({
  baseURL,
  timeout: 30000,
});

export default client;
