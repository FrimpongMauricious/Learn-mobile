import { AxiosError, AxiosInstance } from 'axios';

const FRIENDLY_ERROR_MESSAGE =
  "Couldn't reach the server. Check your connection and try again.";

/**
 * Adds a __DEV__-only request/response logger, then a response interceptor
 * that collapses network errors and 5xx responses into one friendly Error
 * message. 4xx errors are left untouched so screens can read error.response
 * for field-specific messages (e.g. 401 on login, 409 on register).
 */
export function attachInterceptors(instance: AxiosInstance, label: string): AxiosInstance {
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
        console.log(`[${label}] x`, error.response?.status, error.config?.url, error.message);
        return Promise.reject(error);
      }
    );
  }

  instance.interceptors.response.use(
    (response) => response,
    (error: AxiosError) => {
      const status = error.response?.status;
      if (!error.response || (status !== undefined && status >= 500)) {
        return Promise.reject(new Error(FRIENDLY_ERROR_MESSAGE));
      }
      return Promise.reject(error);
    }
  );

  return instance;
}
