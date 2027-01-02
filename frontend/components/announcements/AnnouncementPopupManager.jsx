'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { usePathname } from 'next/navigation';
import { Megaphone, Globe, Building2, Clock, LogIn, X, ChevronRight } from 'lucide-react';
import api from '../../lib/api';
import { useAuth } from '../../context/AuthContext';
import AnnouncementRichContent, {
  resolveAnnouncementImageUrl,
} from '../ui/AnnouncementRichContent';
import { isSafeUrlForUse } from '../../lib/linkSafety';

const PUBLIC_AUTH_PATHS = ['/login', '/register', '/forgot-password'];

function formatScheduleBadge(post) {
  if (post.displayMode === 'TIME_INTERVAL') {
    const mins = parseInt(post.displayIntervalMinutes || '60', 10);
    if (mins % 1440 === 0) {
      const d = mins / 1440;
      return `Every ${d} ${d === 1 ? 'day' : 'days'}`;
    }
    if (mins % 60 === 0) {
      const h = mins / 60;
      return `Every ${h} ${h === 1 ? 'hour' : 'hours'}`;
    }
    return `Every ${mins} ${mins === 1 ? 'minute' : 'minutes'}`;
  }
  return 'Login Announcement';
}

function getIdentityKey(user) {
  return user?.id ? `user_${user.id}` : 'guest';
}

function readJsonStorage(storage, key, fallback) {
  try {
    const raw = storage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch (e) {
    return fallback;
  }
}

function isAnnouncementDue(post, user) {
  if (typeof window === 'undefined' || !post) return false;
  const identityKey = getIdentityKey(user);

  if (post.displayMode === 'TIME_INTERVAL') {
    const intervalMins = Math.max(1, parseInt(post.displayIntervalMinutes || '60', 10));
    const intervalMs = intervalMins * 60 * 1000;
    const map = readJsonStorage(localStorage, `lsc_ann_interval_${identityKey}`, {});
    const lastSeen = Number(map[String(post.id)] || 0);
    return !lastSeen || Date.now() - lastSeen >= intervalMs;
  }

  // EVERY_LOGIN mode
  if (user?.id) {
    const sessionId = localStorage.getItem('lsc_login_session_id') || 'active_session';
    const record = readJsonStorage(localStorage, `lsc_ann_login_${identityKey}`, {
      sessionId: '',
      ids: [],
    });
    if (record.sessionId !== sessionId) {
      return true;
    }
    return !Array.isArray(record.ids) || !record.ids.includes(post.id);
  }

  // Public visitor session check for GLOBAL EVERY_LOGIN notices
  const guestIds = readJsonStorage(sessionStorage, 'lsc_ann_guest_session', []);
  return !Array.isArray(guestIds) || !guestIds.includes(post.id);
}

function markAnnouncementSeen(post, user) {
  if (typeof window === 'undefined' || !post) return;
  const identityKey = getIdentityKey(user);

  if (post.displayMode === 'TIME_INTERVAL') {
    const storageKey = `lsc_ann_interval_${identityKey}`;
    const map = readJsonStorage(localStorage, storageKey, {});
    map[String(post.id)] = Date.now();
    try {
      localStorage.setItem(storageKey, JSON.stringify(map));
    } catch (e) {}
    return;
  }

  if (user?.id) {
    const sessionId = localStorage.getItem('lsc_login_session_id') || 'active_session';
    const storageKey = `lsc_ann_login_${identityKey}`;
    const existing = readJsonStorage(localStorage, storageKey, { sessionId: '', ids: [] });
    const nextIds =
      existing.sessionId === sessionId && Array.isArray(existing.ids)
        ? Array.from(new Set([...existing.ids, post.id]))
        : [post.id];
    try {
      localStorage.setItem(storageKey, JSON.stringify({ sessionId, ids: nextIds }));
    } catch (e) {}
    return;
  }

  const guestIds = readJsonStorage(sessionStorage, 'lsc_ann_guest_session', []);
  const nextGuestIds = Array.isArray(guestIds) ? Array.from(new Set([...guestIds, post.id])) : [post.id];
  try {
    sessionStorage.setItem('lsc_ann_guest_session', JSON.stringify(nextGuestIds));
  } catch (e) {}
}

export default function AnnouncementPopupManager() {
  const { user, loading: authLoading } = useAuth();
  const pathname = usePathname() || '/';

  const [activeFeed, setActiveFeed] = useState([]);
  const [dueQueue, setDueQueue] = useState([]);

  const isSuppressedRoute =
    pathname.startsWith('/exam/') ||
    (!user && PUBLIC_AUTH_PATHS.some((p) => pathname.startsWith(p)));

  const fetchActiveFeed = useCallback(async () => {
    if (isSuppressedRoute) return;
    try {
      const res = await api.get('/posts/active');
      if (res?.success && Array.isArray(res.data)) {
        setActiveFeed(res.data);
      } else {
        setActiveFeed([]);
      }
    } catch (err) {
      // Fail silently so navigation is never disrupted
    }
  }, [isSuppressedRoute]);

  // Refresh feed whenever auth state or announcements change (deferred cleanly past critical initial paint)
  useEffect(() => {
    if (authLoading || isSuppressedRoute) return;
    let cancelled = false;
    const timer = setTimeout(() => {
      if (!cancelled) fetchActiveFeed();
    }, 450);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [authLoading, isSuppressedRoute, user?.id, user?.role, user?.branchId, fetchActiveFeed]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onRefreshNeeded = () => fetchActiveFeed();
    window.addEventListener('lsc:announcements-updated', onRefreshNeeded);
    return () => {
      window.removeEventListener('lsc:announcements-updated', onRefreshNeeded);
    };
  }, [fetchActiveFeed]);

  const evaluateDueAnnouncements = useCallback(() => {
    if (authLoading || isSuppressedRoute || activeFeed.length === 0) {
      setDueQueue([]);
      return;
    }
    const due = activeFeed.filter((post) => isAnnouncementDue(post, user));
    setDueQueue(due);
  }, [authLoading, isSuppressedRoute, activeFeed, user]);

  // Re-evaluate immediately when feed/route/user changes and every 15s for TIME_INTERVAL triggers
  useEffect(() => {
    evaluateDueAnnouncements();
    if (isSuppressedRoute) return undefined;
    const ticker = setInterval(evaluateDueAnnouncements, 15000);
    return () => clearInterval(ticker);
  }, [evaluateDueAnnouncements, isSuppressedRoute]);

  // Periodic background feed sync (every 60s) when tab is visible and route allows notices
  useEffect(() => {
    if (authLoading || isSuppressedRoute) return undefined;
    const poll = setInterval(() => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      fetchActiveFeed();
    }, 60000);
    return () => clearInterval(poll);
  }, [authLoading, isSuppressedRoute, fetchActiveFeed]);

  const current = dueQueue[0] || null;

  const handleDismissCurrent = useCallback(() => {
    if (!current) return;
    markAnnouncementSeen(current, user);
    setDueQueue((prev) => prev.filter((item) => item.id !== current.id));
  }, [current, user]);

  const handleDismissAll = useCallback(() => {
    dueQueue.forEach((item) => markAnnouncementSeen(item, user));
    setDueQueue([]);
  }, [dueQueue, user]);

  useEffect(() => {
    if (!current) return;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') handleDismissCurrent();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [current, handleDismissCurrent]);

  if (!current || isSuppressedRoute) return null;

  const isGlobal = current.scope === 'GLOBAL';

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center p-3 sm:p-5 bg-black/60 md:backdrop-blur-xs overflow-y-auto"
      onClick={handleDismissCurrent}
    >
      <div
        className="bg-white rounded-2xl shadow-2xl border border-gray-200 w-full max-w-xl my-auto overflow-hidden animate-in fade-in zoom-in-95"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-3.5 bg-gradient-to-r from-emerald-800 to-emerald-950 text-white flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-white/15 flex items-center justify-center flex-shrink-0">
              <Megaphone className="w-4 h-4 text-emerald-200" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-white/15 text-emerald-100 inline-flex items-center gap-1">
                  {isGlobal ? <Globe className="w-3 h-3" /> : <Building2 className="w-3 h-3" />}
                  {isGlobal
                    ? 'Global Announcement'
                    : current.branch?.name || 'Branch Announcement'}
                </span>
                <span className="text-[10px] text-emerald-200/90 inline-flex items-center gap-1">
                  {current.displayMode === 'TIME_INTERVAL' ? (
                    <Clock className="w-3 h-3" />
                  ) : (
                    <LogIn className="w-3 h-3" />
                  )}
                  {formatScheduleBadge(current)}
                </span>
                {dueQueue.length > 1 && (
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-400 text-gray-950">
                    1 of {dueQueue.length}
                  </span>
                )}
              </div>
              <h3 className="text-sm sm:text-base font-extrabold truncate mt-0.5">{current.title}</h3>
            </div>
          </div>

          <button
            type="button"
            onClick={handleDismissCurrent}
            className="p-1.5 rounded-lg text-emerald-200 hover:text-white hover:bg-white/10 transition-colors flex-shrink-0"
            aria-label="Close announcement"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-4 sm:p-5 max-h-[calc(100dvh-9rem)] overflow-y-auto space-y-4">
          {current.featuredImage && isSafeUrlForUse(current.featuredImage) && (
            <div className="rounded-xl overflow-hidden border border-gray-200 bg-gray-50 flex justify-center p-2">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={resolveAnnouncementImageUrl(current.featuredImage)}
                alt={current.title}
                loading="lazy"
                decoding="async"
                className="max-h-[38dvh] w-auto object-contain rounded-lg"
              />
            </div>
          )}

          {current.content && (
            <div className="p-3.5 rounded-xl bg-gray-50/70 border border-gray-200 text-gray-900">
              <AnnouncementRichContent html={current.content} />
            </div>
          )}

          <div className="flex items-center justify-between text-[11px] text-gray-400 pt-1">
            <span>{current.branch?.name || ''}</span>
            <span>{new Date(current.publishedAt || current.createdAt).toLocaleDateString()}</span>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="px-5 py-3 bg-gray-50 border-t border-gray-200 flex items-center justify-end gap-2">
          {dueQueue.length > 1 && (
            <button
              type="button"
              onClick={handleDismissAll}
              className="px-3 py-1.5 text-xs font-semibold text-gray-600 hover:text-gray-900 rounded-lg hover:bg-gray-200/60 transition-colors"
            >
              Dismiss All ({dueQueue.length})
            </button>
          )}
          <button
            type="button"
            onClick={handleDismissCurrent}
            className="px-4 py-2 text-xs font-bold bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg shadow-xs inline-flex items-center gap-1.5 transition-colors"
          >
            <span>{dueQueue.length > 1 ? 'Next Announcement' : 'Got It, Close'}</span>
            {dueQueue.length > 1 && <ChevronRight className="w-3.5 h-3.5" />}
          </button>
        </div>
      </div>
    </div>
  );
}
