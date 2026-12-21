import axios from "axios";

const API_BASE_URL = import.meta.env.VITE_API_URL || "http://127.0.0.1:8000";

const api = axios.create({
  baseURL: API_BASE_URL,
});

// Automatically attach JWT token from localStorage to every request
api.interceptors.request.use((config) => {
  const token = localStorage.getItem("token");
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

export const authAPI = {
  register: (email, password) =>
    api.post("/auth/register", { email, password }),

  login: (email, password) => {
    // FastAPI OAuth2PasswordRequestForm expects x-www-form-urlencoded
    const formData = new URLSearchParams();
    formData.append("username", email);
    formData.append("password", password);
    return api.post("/auth/login", formData, {
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
    });
  },

  me: () => api.get("/auth/me"),
};

export const documentsAPI = {
  list: () => api.get("/documents/"),

  upload: (title, file, language = "english", focusScope = "") => {
    const formData = new FormData();
    formData.append("title", title);
    formData.append("file", file);
    formData.append("language", language);
    formData.append("focus_scope", focusScope);
    return api.post("/documents/upload", formData, {
      headers: { "Content-Type": "multipart/form-data" },
    });
  },
};

export const quizzesAPI = {
  generate: (documentId, numQuestions = 5) =>
    api.post(`/quizzes/${documentId}/generate?num_questions=${numQuestions}`),

  submit: (attemptId, answers) =>
    api.post(`/quizzes/${attemptId}/submit`, { answers }),

  history: (documentId) => api.get(`/quizzes/${documentId}/history`),
};

export default api;