import { supabase } from './supabaseClient.js';
import { ApiError } from './errors.js';

const CONFIGURED_API_BASE = (typeof import.meta !== 'undefined' && import.meta.env?.VITE_API_BASE_URL) || '';

/**
 * Normalizes API base URL and endpoint paths
 * @param {string} configuredBaseUrl - Raw environment variable (VITE_API_BASE_URL)
 * @param {string} endpoint - Relative endpoint path (e.g. '/documents' or '/api/v1/documents')
 * @returns {string} Fully qualified or normalized relative path
 */
export function resolveApiUrl(configuredBaseUrl, endpoint) {
  let base = (configuredBaseUrl || '').trim().replace(/\/+$/, '');
  const hasVersionInBase = /\/api\/v1$/i.test(base);
  let cleanEndpoint = (endpoint || '').trim();
  if (!cleanEndpoint.startsWith('/')) cleanEndpoint = '/' + cleanEndpoint;
  cleanEndpoint = cleanEndpoint.replace(/^\/api\/v1/i, '');

  if (hasVersionInBase) {
    return `${base}${cleanEndpoint}`;
  }

  if (base.length > 0) {
    return `${base}/api/v1${cleanEndpoint}`;
  }

  return `/api/v1${cleanEndpoint}`;
}

// Token refresh mutex to prevent concurrent refresh stampedes
let isRefreshing = false;
let refreshSubscribers = [];

function subscribeTokenRefresh(cb) {
  refreshSubscribers.push(cb);
}

function onRefreshed(token) {
  refreshSubscribers.forEach((cb) => cb(token));
  refreshSubscribers = [];
}

/**
 * Dispatches an HTTP request through the centralized API pipeline
 * @param {string} endpoint - Endpoint path (e.g. '/documents' or '/auth/me')
 * @param {RequestInit & { params?: Record<string, any> }} [options={}] - Standard fetch options plus query params
 * @param {boolean} [isRetry=false] - Whether this is an internal retry after token refresh
 * @returns {Promise<any>} Normalized response payload
 */
export async function apiRequest(endpoint, options = {}, isRetry = false) {
  let url = resolveApiUrl(CONFIGURED_API_BASE, endpoint);

  // Append query parameters if provided
  if (options.params && typeof options.params === 'object') {
    const searchParams = new URLSearchParams();
    Object.entries(options.params).forEach(([k, v]) => {
      if (v !== undefined && v !== null && v !== '') {
        searchParams.append(k, String(v));
      }
    });
    const queryString = searchParams.toString();
    if (queryString) {
      url += (url.includes('?') ? '&' : '?') + queryString;
    }
  }

  // 1. Get current session token from Supabase Auth
  let token = null;
  try {
    const { data: sessionData } = await supabase.auth.getSession();
    token = sessionData?.session?.access_token;
  } catch (err) {
    // If running in unit test or offline mode without supabase initialized
    token = null;
  }

  // 2. Prepare headers
  const headers = new Headers(options.headers || {});
  if (!headers.has('Content-Type') && !(options.body instanceof FormData)) {
    headers.set('Content-Type', 'application/json');
  }
  if (token && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${token}`);
  }
  if (!headers.has('X-Request-Id')) {
    const genId = typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36);
    headers.set('X-Request-Id', genId);
  }

  const fetchOptions = {
    ...options,
    headers,
  };
  delete fetchOptions.params;

  try {
    const response = await fetch(url, fetchOptions);

    // 3. Handle Token Expiration (HTTP 401)
    if (response.status === 401 && !isRetry && token) {
      if (!isRefreshing) {
        isRefreshing = true;
        try {
          const { data: refreshData, error: refreshError } = await supabase.auth.refreshSession();
          if (refreshError || !refreshData?.session) {
            isRefreshing = false;
            if (typeof window !== 'undefined' && !window.location.pathname.includes('/auth/accept-invitation')) {
              await supabase.auth.signOut();
            }
            throw new ApiError(401, 'SESSION_EXPIRED', 'Your session has expired. Please log in again.');
          }
          const newToken = refreshData.session.access_token;
          isRefreshing = false;
          onRefreshed(newToken);
          // Retry original request with new token
          return apiRequest(endpoint, options, true);
        } catch (err) {
          isRefreshing = false;
          throw err;
        }
      } else {
        // Await existing in-progress refresh
        return new Promise((resolve, reject) => {
          subscribeTokenRefresh((newToken) => {
            if (!newToken) {
              return reject(new ApiError(401, 'SESSION_EXPIRED', 'Session expired'));
            }
            apiRequest(endpoint, options, true).then(resolve).catch(reject);
          });
        });
      }
    }

    // 4. Parse Response Body
    let data = null;
    const contentType = response.headers.get('content-type') || '';
    if (contentType.includes('application/json')) {
      data = await response.json();
    } else {
      data = await response.text();
    }

    // 5. Handle HTTP Errors
    if (!response.ok) {
      const errObj = data?.error || {};
      const status = response.status;
      const code = errObj.code || (status === 403 ? 'FORBIDDEN' : status === 404 ? 'NOT_FOUND' : 'API_ERROR');
      const message = errObj.message || data?.message || `Request failed with status ${status}`;
      const details = errObj.details || data?.details || null;
      const requestId = data?.requestId || response.headers.get('x-request-id') || null;

      throw new ApiError(status, code, message, details, requestId);
    }

    // 6. Normalize Success Response Envelope
    // JSend format: { status: 'success', data: { ... } }
    if (data && typeof data === 'object' && data.status === 'success' && data.data !== undefined) {
      return data.data;
    }

    // Auth format: { success: true, ... }
    return data;
  } catch (error) {
    if (error instanceof ApiError) {
      throw error;
    }
    // Network / abort errors
    if (error.name === 'AbortError') {
      throw new ApiError(0, 'REQUEST_ABORTED', 'Request was cancelled.');
    }
    throw new ApiError(0, 'NETWORK_ERROR', error.message || 'Network connection failed. Please check your connectivity.');
  }
}

/**
 * Convenience HTTP verb helpers
 */
export const apiClient = {
  get: (endpoint, options) => apiRequest(endpoint, { ...options, method: 'GET' }),
  post: (endpoint, body, options) =>
    apiRequest(endpoint, {
      ...options,
      method: 'POST',
      body: typeof body === 'string' ? body : JSON.stringify(body),
    }),
  patch: (endpoint, body, options) =>
    apiRequest(endpoint, {
      ...options,
      method: 'PATCH',
      body: typeof body === 'string' ? body : JSON.stringify(body),
    }),
  delete: (endpoint, options) => apiRequest(endpoint, { ...options, method: 'DELETE' }),
};
