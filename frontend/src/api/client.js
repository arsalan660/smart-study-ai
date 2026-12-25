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
    const formData = new URLSearchParams();
    formData.append("username", email);
    formData.append("password", password);
    return api.post("/auth/login", formData, {
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
    });
  },

  guest: () => api.post("/auth/guest"),

  me: () => api.get("/auth/me"),
};

export const documentsAPI = {
  list: () => api.get("/documents/"),

  upload: (title, files, language = "english", focusScope = "", subject = "") => {
    const formData = new FormData();
    if (subject.trim()) formData.append("subject", subject.trim());
    formData.append("title", title);
    formData.append("language", language);
    formData.append("focus_scope", focusScope);

    const fileList = Array.isArray(files) ? files : [files];
    fileList.forEach((f) => {
      if (f) formData.append("files", f);
    });

    return api.post("/documents/upload", formData, {
      headers: { "Content-Type": "multipart/form-data" },
    });
  },
  ask: (documentId, question) =>
    api.post(`/documents/${documentId}/ask`, { question }),
};

export const quizzesAPI = {
  generate: (documentId, numQuestions = 5) =>
    api.post(`/quizzes/${documentId}/generate?num_questions=${numQuestions}`),

  submit: (attemptId, answers) =>
    api.post(`/quizzes/${attemptId}/submit`, { answers }),

  history: (documentId) => api.get(`/quizzes/${documentId}/history`),
};

export default api;