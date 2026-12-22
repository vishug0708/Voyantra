import axios from 'axios';

const normalizeApiBaseUrl = (rawUrl) => {
  const cleaned = String(rawUrl || '').trim().replace(/\/+$/, '');
  if (!cleaned) return '';
  // Collapse accidental duplicate /api/api suffix
  const deduped = cleaned.replace(/(\/api)+$/i, '/api');
  return deduped.endsWith('/api') ? deduped : `${deduped}/api`;
};

const resolveBaseUrl = () => {
  const envUrl = import.meta.env.VITE_API_URL;
  if (envUrl && envUrl.trim()) {
    return normalizeApiBaseUrl(envUrl);
  }
  if (import.meta.env.DEV) {
    return 'http://localhost:5000/api';
  }
  return '/api';
};

const api = axios.create({
  baseURL: resolveBaseUrl(),
  timeout: 45000,
  withCredentials: true,
  headers: {
    'Content-Type': 'application/json',
  },
});

let unauthorizedHandler = null;

export const setUnauthorizedHandler = (handler) => {
  unauthorizedHandler = handler;
};

api.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem('voyantra_token');
    if (token && !config.headers.Authorization) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

const extractHttpErrorMessage = (error) => {
  const status = error.response?.status;
  const serverMessage = error.response?.data?.message;
  if (serverMessage) return serverMessage;

  if (status === 400) return 'Please check your input and try again.';
  if (status === 401) return 'Authentication required. Please log in again.';
  if (status === 403) return 'Access denied by server security policy.';
  if (status === 404) return 'Requested API endpoint was not found.';
  if (status === 405) {
    return 'API request reached the frontend host instead of the backend server. Check VITE_API_URL.';
  }
  if (status === 429) return 'Too many requests. Please wait a moment and try again.';
  if (status >= 500) return `Server error (HTTP ${status}). Please try again shortly.`;

  if (error.code === 'ECONNABORTED') {
    return 'The server took too long to respond. Please try again.';
  }
  if (error.request && !error.response) {
    return 'Unable to reach the backend server. Please check your internet connection or CORS/API configuration.';
  }
  return 'An unexpected error occurred. Please try again.';
};

api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (axios.isCancel(error)) {
      return Promise.reject(error);
    }

    const status = error.response?.status;
    if (status === 401 && typeof unauthorizedHandler === 'function') {
      unauthorizedHandler();
    }

    const enhancedError = new Error(extractHttpErrorMessage(error));
    enhancedError.status = status;
    enhancedError.isNetworkError = Boolean(error.request && !error.response);
    enhancedError.originalError = error;
    return Promise.reject(enhancedError);
  }
);

export const createAbortController = () => new AbortController();

export default api;
