/**
 * LSC ExamHub - Internal Website Search Interaction Tracker
 * Privacy-safe tracking of internal search queries and result selections (redacts emails/12-digit IDs).
 */
(function (globalScope) {
  'use strict';

  var STORAGE_KEY = 'lsc_search_events_v1';
  var MAX_EVENTS = 50;

  function sanitizeSearchTerm(raw) {
    var text = String(raw || '').trim();
    if (!text) return '';
    // Redact email addresses or 12-digit Aadhaar-like numbers before logging
    text = text.replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, '[email]');
    text = text.replace(/\b\d{10,12}\b/g, '[id]');
    return text.slice(0, 100);
  }

  function readEvents() {
    try {
      var raw = globalScope.sessionStorage.getItem(STORAGE_KEY);
      var parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch (_) {
      return [];
    }
  }

  function writeEvents(events) {
    try {
      globalScope.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(events.slice(-MAX_EVENTS)));
    } catch (_) {}
  }

  function emitAnalyticsEvent(eventName, detail) {
    if (Array.isArray(globalScope.dataLayer)) {
      globalScope.dataLayer.push(Object.assign({ event: eventName }, detail));
    }
    if (typeof globalScope.gtag === 'function') {
      globalScope.gtag('event', eventName, detail);
    }
    try {
      document.dispatchEvent(new CustomEvent('lsc:' + eventName, { detail: detail, bubbles: true }));
    } catch (_) {}
  }

  var tracker = {
    trackSearch: function (query, options) {
      var opts = options || {};
      var sanitized = sanitizeSearchTerm(query);
      if (!sanitized) return null;

      var entry = {
        type: 'search',
        query: sanitized,
        source: String(opts.source || 'site_search'),
        resultCount: typeof opts.resultCount === 'number' ? opts.resultCount : null,
        path: globalScope.location ? globalScope.location.pathname : '/',
        timestamp: new Date().toISOString(),
      };

      var events = readEvents();
      events.push(entry);
      writeEvents(events);

      emitAnalyticsEvent('internal_search', {
        search_term: entry.query,
        search_source: entry.source,
        result_count: entry.resultCount,
        page_path: entry.path,
      });

      return entry;
    },

    trackResultClick: function (query, targetUrl, options) {
      var opts = options || {};
      var entry = {
        type: 'search_select',
        query: sanitizeSearchTerm(query),
        source: String(opts.source || 'site_search'),
        targetUrl: String(targetUrl || ''),
        label: String(opts.label || '').slice(0, 80),
        timestamp: new Date().toISOString(),
      };

      var events = readEvents();
      events.push(entry);
      writeEvents(events);

      emitAnalyticsEvent('internal_search_select', {
        search_term: entry.query,
        target_url: entry.targetUrl,
        search_source: entry.source,
      });

      return entry;
    },

    getHistory: function () {
      return readEvents();
    },

    clearHistory: function () {
      try {
        globalScope.sessionStorage.removeItem(STORAGE_KEY);
      } catch (_) {}
    },
  };

  globalScope.LscSearchTracker = tracker;

  if (typeof document !== 'undefined') {
    var debounceMap = new WeakMap();
    document.addEventListener(
      'input',
      function (ev) {
        var target = ev.target;
        if (!target || target.tagName !== 'INPUT') return;
        var placeholder = (target.getAttribute('placeholder') || '').toLowerCase();
        var isSearchField = target.type === 'search' || placeholder.indexOf('search') !== -1;
        if (!isSearchField) return;

        var existingTimer = debounceMap.get(target);
        if (existingTimer) clearTimeout(existingTimer);

        debounceMap.set(
          target,
          setTimeout(function () {
            if (target.value && target.value.trim().length >= 2) {
              tracker.trackSearch(target.value, { source: target.id || 'input_search' });
            }
          }, 600)
        );
      },
      true
    );
  }
})(typeof window !== 'undefined' ? window : globalThis);
