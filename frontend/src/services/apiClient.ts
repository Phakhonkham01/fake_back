import axios, { AxiosError, type AxiosInstance, type InternalAxiosRequestConfig } from 'axios';

const BASE_URL = import.meta.env.VITE_API_URL ?? 'http://localhost:3100/api';

export interface ApiEnvelope<T> {
  success: boolean;
  data: T;
}

type TokenGetter = () => string | null;
type OnUnauthorized = () => void;

let getAccessToken: TokenGetter = () => null;
let onUnauthorized: OnUnauthorized = () => undefined;

/** Wired up once by the auth store so this module stays dependency-free. */
export function configureApi(options: { getAccessToken: TokenGetter; onUnauthorized: OnUnauthorized }) {
  getAccessToken = options.getAccessToken;
  onUnauthorized = options.onUnauthorized;
}

export const api: AxiosInstance = axios.create({
  baseURL: BASE_URL,
  timeout: 20_000,
  headers: { 'Content-Type': 'application/json' },
});

api.interceptors.request.use((config: InternalAxiosRequestConfig) => {
  const token = getAccessToken();
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

api.interceptors.response.use(
  (response) => response,
  (error: AxiosError) => {
    const status = error.response?.status;
    const code = (error.response?.data as { error?: { code?: string } } | undefined)?.error?.code;

    // A rejected token means the session is gone - drop it and let the router
    // bounce to /login. A wrong PIN is also 401 but must NOT log the user out.
    if (status === 401 && code !== 'INVALID_PIN' && code !== 'INVALID_CREDENTIALS') {
      onUnauthorized();
    }

    return Promise.reject(error);
  },
);

/** Unwraps the `{ success, data }` envelope the API always returns. */
export async function unwrap<T>(promise: Promise<{ data: ApiEnvelope<T> }>): Promise<T> {
  const response = await promise;
  return response.data.data;
}

export { BASE_URL };
