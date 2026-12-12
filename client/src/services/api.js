import axios from 'axios';

export const api = axios.create({
  baseURL: '/api/v1',
  withCredentials: true,
  headers: {
    'Content-Type': 'application/json',
  },
});

let authHandlers = {
  getAccessToken: () => null,
  onTokenRefreshed: () => {},
  onAuthFailure: () => {},
};

export function configureApiAuth(handlers) {
  authHandlers = { ...authHandlers, ...handlers };
}

let refreshInFlight = null;

api.interceptors.request.use((config) => {
  const token = authHandlers.getAccessToken();
  if (token) {
    config.headers = config.headers || {};
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error?.config;
    const status = error?.response?.status;
    const url = originalRequest?.url || '';

    const isAuthEndpoint =
      url.includes('/auth/login') ||
      url.includes('/auth/register') ||
      url.includes('/auth/refresh');

    if (status === 401 && originalRequest && !originalRequest._retry && !isAuthEndpoint) {
      originalRequest._retry = true;
      try {
        if (!refreshInFlight) {
          refreshInFlight = api
            .post('/auth/refresh')
            .then((res) => {
              const { accessToken, user } = res.data;
              authHandlers.onTokenRefreshed(accessToken, user);
              return accessToken;
            })
            .finally(() => {
              refreshInFlight = null;
            });
        }

        const freshToken = await refreshInFlight;
        originalRequest.headers = originalRequest.headers || {};
        originalRequest.headers.Authorization = `Bearer ${freshToken}`;
        return api(originalRequest);
      } catch (refreshError) {
        authHandlers.onAuthFailure();
        return Promise.reject(refreshError);
      }
    }

    return Promise.reject(error);
  }
);

export function extractErrorMessage(err) {
  const data = err?.response?.data;
  if (data) {
    if (Array.isArray(data.errors) && data.errors.length > 0) {
      return `${data.detail || 'Validation failed'}: ${data.errors
        .map((e) => `${e.path} (${e.message})`)
        .join(', ')}`;
    }
    if (data.detail) return data.detail;
  }
  return err?.message || 'An unexpected error occurred';
}
