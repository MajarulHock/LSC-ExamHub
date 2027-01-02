// ============================================================
// LSC ExamHub - Centralized Frontend API Client
// Handles authentication headers, error normalization, and token refresh
// ============================================================

const ENV_API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000/api/v1';

function resolveApiBaseUrl() {
  if (ENV_API_BASE_URL.startsWith('/')) {
    return ENV_API_BASE_URL;
  }
  if (typeof window !== 'undefined') {
    const host = window.location.hostname;
    if (host && host !== 'localhost' && host !== '127.0.0.1' && ENV_API_BASE_URL.includes('localhost')) {
      return '/api/v1';
    }
  }
  return ENV_API_BASE_URL;
}

class ApiClient {
  constructor() {
    this.baseUrl = resolveApiBaseUrl();
    this._inFlightGets = new Map();
    this._readCache = new Map();
  }

  invalidateCache(prefix = '') {
    if (!prefix) {
      this._readCache.clear();
      return;
    }
    for (const key of this._readCache.keys()) {
      if (key.includes(prefix)) {
        this._readCache.delete(key);
      }
    }
  }

  hasSessionCookie() {
    if (typeof document === 'undefined') return false;
    return document.cookie.split(';').some((c) => c.trim().startsWith('lsc_session_active='));
  }

  clearSession() {
    if (typeof window === 'undefined') return;
    this._readCache.clear();
    this._inFlightGets.clear();
    localStorage.removeItem('lsc_token');
    localStorage.removeItem('lsc_user');
    localStorage.removeItem('lsc_last_activity');
    localStorage.removeItem('lsc_login_session_id');
    document.cookie = 'lsc_session_active=; path=/; expires=Thu, 01 Jan 1970 00:00:00 GMT; SameSite=Lax';
  }

  getToken() {
    if (typeof window === 'undefined') return null;
    const token = localStorage.getItem('lsc_token');
    if (!token) return null;

    // Verify session cookie: if browser was closed, session cookie was destroyed by the browser
    if (!this.hasSessionCookie()) {
      this.clearSession();
      return null;
    }

    return token;
  }

  setToken(token) {
    if (typeof window === 'undefined') return;
    if (token) {
      localStorage.setItem('lsc_token', token);
      // Browser session cookie (no expires/max-age): purged automatically upon browser close
      document.cookie = 'lsc_session_active=1; path=/; SameSite=Lax';
      localStorage.setItem('lsc_last_activity', Date.now().toString());
    } else {
      this.clearSession();
    }
  }

  getUser() {
    if (typeof window === 'undefined') return null;
    if (!this.getToken()) return null;
    const userStr = localStorage.getItem('lsc_user');
    try {
      return userStr ? JSON.parse(userStr) : null;
    } catch (e) {
      return null;
    }
  }

  setUser(user) {
    if (typeof window === 'undefined') return;
    if (user) {
      localStorage.setItem('lsc_user', JSON.stringify(user));
    } else {
      localStorage.removeItem('lsc_user');
    }
  }

  async refreshAuthToken() {
    if (this._refreshPromise) {
      return this._refreshPromise;
    }

    this._refreshPromise = (async () => {
      try {
        const refreshUrl = `${this.baseUrl}/auth/refresh`;
        const res = await fetch(refreshUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'include',
        });
        const data = await res.json().catch(() => ({}));
        if (res.ok && data?.success && data?.data?.accessToken) {
          this.setToken(data.data.accessToken);
          return true;
        }
        return false;
      } catch (e) {
        return false;
      } finally {
        this._refreshPromise = null;
      }
    })();

    return this._refreshPromise;
  }

  async request(endpoint, options = {}, isRetry = false) {
    const url = endpoint.startsWith('http') ? endpoint : `${this.baseUrl}${endpoint.startsWith('/') ? '' : '/'}${endpoint}`;
    
    const token = this.getToken();
    const headers = {
      ...options.headers,
    };

    // FormData must allow the browser to auto-generate multipart/form-data; boundary=...
    if (options.body instanceof FormData) {
      delete headers['Content-Type'];
      delete headers['content-type'];
    } else {
      headers['Content-Type'] = 'application/json';
    }

    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }

    const config = {
      cache: options.cache || 'no-store',
      ...options,
      headers,
      credentials: 'include', // Include HttpOnly cookies
    };

    if (options.body && typeof options.body === 'object' && !(options.body instanceof FormData)) {
      config.body = JSON.stringify(options.body);
    }

    try {
      const response = await fetch(url, config);

      // Check if server issued a new access token
      const newAccessToken = response.headers.get('X-New-Access-Token') || response.headers.get('x-new-access-token');
      if (newAccessToken) {
        this.setToken(newAccessToken);
      }

      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        // If 401 token expired and we haven't retried yet, attempt automatic refresh
        if (
          response.status === 401 &&
          !isRetry &&
          !endpoint.includes('/auth/login') &&
          !endpoint.includes('/auth/refresh')
        ) {
          const refreshed = await this.refreshAuthToken();
          if (refreshed) {
            return this.request(endpoint, options, true);
          }
        }

        // Normalize error
        const error = new Error(data.message || `Request failed with status ${response.status}`);
        error.code = data.code || 'API_ERROR';
        error.errors = data.errors || [error.message];
        error.status = response.status;
        throw error;
      }

      return data;
    } catch (error) {
      throw error;
    }
  }

  get(endpoint, headers = {}, cacheOptions = {}) {
    const method = 'GET';
    const token = this.getToken() || '';
    const cacheKey = `${token.slice(-16)}:${endpoint}`;
    const ttlMs = typeof cacheOptions.ttlMs === 'number'
      ? cacheOptions.ttlMs
      : /^\/(settings\/public|courses\?scope=GLOBAL|subscription-plans|curriculum\/)/.test(endpoint)
      ? 15000
      : 0;

    if (ttlMs > 0 && !cacheOptions.bypassCache) {
      const cached = this._readCache.get(cacheKey);
      if (cached && cached.expiresAt > Date.now()) {
        return Promise.resolve(cached.data);
      }
    }

    if (this._inFlightGets.has(cacheKey)) {
      return this._inFlightGets.get(cacheKey);
    }

    const reqPromise = this.request(endpoint, { method, headers })
      .then((res) => {
        if (ttlMs > 0 && res?.success) {
          this._readCache.set(cacheKey, { data: res, expiresAt: Date.now() + ttlMs });
        }
        return res;
      })
      .finally(() => {
        this._inFlightGets.delete(cacheKey);
      });

    this._inFlightGets.set(cacheKey, reqPromise);
    return reqPromise;
  }

  post(endpoint, body = {}, headers = {}) {
    this.invalidateCache();
    return this.request(endpoint, { method: 'POST', body, headers });
  }

  put(endpoint, body = {}, headers = {}) {
    this.invalidateCache();
    return this.request(endpoint, { method: 'PUT', body, headers });
  }

  patch(endpoint, body = {}, headers = {}) {
    this.invalidateCache();
    return this.request(endpoint, { method: 'PATCH', body, headers });
  }

  delete(endpoint, body = null, headers = {}) {
    this.invalidateCache();
    const options = { method: 'DELETE', headers };
    if (body) {
      options.body = body;
    }
    return this.request(endpoint, options);
  }

  async download(endpoint, fallbackFilename = 'download.xlsx', isRetry = false) {
    const url = endpoint.startsWith('http')
      ? endpoint
      : `${this.baseUrl}${endpoint.startsWith('/') ? '' : '/'}${endpoint}`;
    const token = this.getToken();
    const headers = token ? { Authorization: `Bearer ${token}` } : {};

    const response = await fetch(url, {
      method: 'GET',
      headers,
      credentials: 'include',
    });

    if (response.status === 401 && !isRetry) {
      const refreshed = await this.refreshAuthToken();
      if (refreshed) {
        return this.download(endpoint, fallbackFilename, true);
      }
    }

    if (!response.ok) {
      const errJson = await response.json().catch(() => ({}));
      throw new Error(errJson.message || `Download failed with status ${response.status}`);
    }

    const blob = await response.blob();
    const disp = response.headers.get('content-disposition') || response.headers.get('Content-Disposition') || '';
    const nameMatch = disp.match(/filename="?([^";]+)"?/i);
    const filename = nameMatch ? nameMatch[1].trim() : fallbackFilename;

    const objectUrl = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = objectUrl;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(objectUrl), 1500);
    return { filename, size: blob.size };
  }
}

const api = new ApiClient();

export function resolveBackendAssetUrl(url) {
  if (!url || typeof url !== 'string') return '';
  if (/^(https?:|data:|blob:)/i.test(url)) return url;
  if (url.startsWith('/uploads/')) return url;
  const backendOrigin = ENV_API_BASE_URL.replace(/\/api\/v\d+\/?$/, '');
  return `${backendOrigin}${url.startsWith('/') ? '' : '/'}${url}`;
}

export default api;
