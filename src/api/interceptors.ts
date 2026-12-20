import { AxiosError, AxiosInstance } from 'axios';

export const FRIENDLY_ERROR_MESSAGE =
  "Couldn't reach the server. Check your connection and try again.";

interface InterceptorOptions {
  /**
   * Return true for a 5xx response that should be rejected with the original
   * AxiosError (status and body intact) instead of the friendly message, so a
   * screen can recognise it. Never called for network errors with no response.
   */
  passThroughServerError?: (error: AxiosError) => boolean;
}

const MAX_LOGGED_BODY_CHARS = 500;

/** JSON-stringifies a response body for the dev logger, truncated to 500 characters. */
function formatBodyForLog(data: unknown): string {
  let text: string;
  try {
    text = typeof data === 'string' ? data : JSON.stringify(data) ?? String(data);
  } catch {
    text = String(data);
  }
  return text.length > MAX_LOGGED_BODY_CHARS ? `${text.slice(0, MAX_LOGGED_BODY_CHARS)}…` : text;
}

/**
 * Adds a __DEV__-only request/response logger, then a response interceptor
 * that collapses network errors and 5xx responses into one friendly Error
 * message. 4xx errors are left untouched so screens can read error.response
 * for field-specific messages (e.g. 401 on login, 409 on register). 5xx
 * responses matched by options.passThroughServerError are left untouched too.
 */
export function attachInterceptors(
  instance: AxiosInstance,
  label: string,
  options: InterceptorOptions = {}
): AxiosInstance {
  if (__DEV__) {
    instance.interceptors.request.use((config) => {
      console.log(`[${label}] ->`, config.method?.toUpperCase(), config.url);
      return config;
    });

    instance.interceptors.response.use(
      (response) => {
        console.log(`[${label}] <-`, response.status, response.config.url);
        return response;
      },
      (error: AxiosError) => {
        if (error.response) {
          console.log(
            `[${label}] x`,
            error.response.status,
            error.config?.url,
            formatBodyForLog(error.response.data)
          );
        } else {
          console.log(`[${label}] x`, undefined, error.config?.url, error.message);
        }
        return Promise.reject(error);
      }
    );
  }

  instance.interceptors.response.use(
    (response) => response,
    (error: AxiosError) => {
      const status = error.response?.status;
      if (!error.response) {
        return Promise.reject(new Error(FRIENDLY_ERROR_MESSAGE));
      }
      if (status !== undefined && status >= 500) {
        if (options.passThroughServerError?.(error)) {
          return Promise.reject(error);
        }
        return Promise.reject(new Error(FRIENDLY_ERROR_MESSAGE));
      }
      return Promise.reject(error);
    }
  );

  return instance;
}
