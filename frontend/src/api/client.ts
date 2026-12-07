import axios, { AxiosError } from "axios";

// An empty VITE_API_URL means "same origin" (the API is reverse-proxied under /api).
export const API_URL = (import.meta.env.VITE_API_URL ?? "http://localhost:8000").replace(/\/$/, "");

const apiClient = axios.create({
  baseURL: `${API_URL}/api/v1`,
  timeout: 60_000,
});

let tokenGetter: (() => Promise<string | null>) | null = null;

export function setAuthToken(getToken: () => Promise<string | null>) {
  tokenGetter = getToken;
}

export async function getAuthToken(): Promise<string | null> {
  return tokenGetter ? tokenGetter() : null;
}

apiClient.interceptors.request.use(async (config) => {
  const token = await getAuthToken();
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

export class ApiError extends Error {
  status: number;
  code?: string;
  requestId?: string;

  constructor(message: string, status: number, code?: string, requestId?: string) {
    super(message);
    this.status = status;
    this.code = code;
    this.requestId = requestId;
  }
}

interface ErrorBody {
  detail?: unknown;
  code?: string;
  request_id?: string;
}

function messageFromDetail(detail: unknown): string | null {
  if (typeof detail === "string") return detail;
  if (Array.isArray(detail) && detail[0]?.msg) return String(detail[0].msg);
  return null;
}

apiClient.interceptors.response.use(
  (response) => response,
  (error: AxiosError<ErrorBody>) => {
    if (!error.response) {
      const offline = typeof navigator !== "undefined" && !navigator.onLine;
      return Promise.reject(
        new ApiError(offline ? "You appear to be offline." : "Can't reach the server. Please try again.", 0),
      );
    }
    const { status, data } = error.response;
    const fallback =
      status === 401
        ? "Your session expired. Please sign in again."
        : status === 403
          ? "You don't have permission to do that."
          : status === 429
            ? "Too many requests. Please slow down."
            : status >= 500
              ? "Something went wrong on our side."
              : "Request failed.";
    return Promise.reject(
      new ApiError(messageFromDetail(data?.detail) ?? fallback, status, data?.code, data?.request_id),
    );
  },
);

export function errorMessage(err: unknown, fallback = "Something went wrong."): string {
  if (err instanceof ApiError || err instanceof Error) return err.message || fallback;
  return fallback;
}

export default apiClient;
