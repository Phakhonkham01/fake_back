import { AxiosError } from 'axios';

export interface ApiErrorShape {
  code: string;
  message: string;
  details?: { path: string; message: string }[];
  status?: number;
}

/**
 * Normalises anything thrown by the API client into one shape, so every screen
 * can render errors the same way.
 */
export function toApiError(error: unknown): ApiErrorShape {
  if (error instanceof AxiosError) {
    if (!error.response) {
      return {
        code: error.code === 'ECONNABORTED' ? 'TIMEOUT' : 'NETWORK_ERROR',
        message: 'Cannot reach the API. Is the backend running?',
      };
    }

    const body = error.response.data as { error?: ApiErrorShape } | undefined;
    if (body?.error) {
      return { ...body.error, status: error.response.status };
    }

    return {
      code: `HTTP_${error.response.status}`,
      message: error.response.statusText || 'Request failed',
      status: error.response.status,
    };
  }

  if (error instanceof Error) return { code: 'CLIENT_ERROR', message: error.message };
  return { code: 'UNKNOWN_ERROR', message: 'Something went wrong.' };
}

export function errorMessage(error: unknown): string {
  const api = toApiError(error);
  if (api.details?.length) {
    return `${api.message} (${api.details.map((d) => `${d.path}: ${d.message}`).join('; ')})`;
  }
  return api.message;
}

export function isCode(error: unknown, ...codes: string[]): boolean {
  return codes.includes(toApiError(error).code);
}
