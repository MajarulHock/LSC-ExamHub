// ============================================================
// LSC ExamHub - React Authentication Context
// ============================================================

'use client';

import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import { useRouter } from 'next/navigation';
import api from '../lib/api';
import AuthTransitionOverlay from '../components/ui/AuthTransitionOverlay';

const AuthContext = createContext(null);

// 1 Hour Inactivity Limit (60 minutes = 3,600,000 ms)
const INACTIVITY_TIMEOUT_MS = 60 * 60 * 1000;

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [authTransition, setAuthTransition] = useState({
    active: false,
    type: null, // 'LOGIN' | 'LOGOUT'
    title: '',
    message: '',
    userName: '',
  });
  const router = useRouter();
  const userRef = useRef(user);
  useEffect(() => {
    userRef.current = user;
  }, [user]);

  // Inactivity auto-logout handler
  const handleInactivityLogout = useCallback(() => {
    const token = api.getToken();
    const activeUser = userRef.current;
    if (!token && !activeUser) return;

    setAuthTransition({
      active: true,
      type: 'LOGOUT',
      title: 'Session Inactivity Timeout',
      message: 'You have been automatically logged out due to 1 hour of inactivity. Please sign in again.',
      userName: activeUser?.name || '',
    });

    api.clearSession();
    setUser(null);

    setTimeout(() => {
      router.push('/login?reason=inactivity');
      setTimeout(() => {
        setAuthTransition({ active: false, type: null, title: '', message: '', userName: '' });
      }, 600);
    }, 1200);
  }, [router]);

  // Track browser tabs to detect when the browser / all tabs were closed
  useEffect(() => {
    if (typeof window === 'undefined') return;

    const lastClosedAt = parseInt(localStorage.getItem('lsc_all_tabs_closed_at') || '0', 10);
    const now = Date.now();
    // If closed more than 3500ms ago, browser / all tabs were closed! (not a quick page reload)
    if (lastClosedAt > 0 && now - lastClosedAt > 3500) {
      api.clearSession();
      localStorage.removeItem('lsc_all_tabs_closed_at');
    } else {
      localStorage.removeItem('lsc_all_tabs_closed_at');
    }

    let tabId = sessionStorage.getItem('lsc_tab_id');
    if (!tabId) {
      tabId = 'tab_' + Math.random().toString(36).substring(2, 9) + '_' + Date.now();
      sessionStorage.setItem('lsc_tab_id', tabId);
    }

    const updateHeartbeat = () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      try {
        const raw = localStorage.getItem('lsc_active_tabs');
        const tabs = raw ? JSON.parse(raw) : {};
        const currentTime = Date.now();
        tabs[tabId] = currentTime;
        for (const [id, ts] of Object.entries(tabs)) {
          if (currentTime - ts > 35000) {
            delete tabs[id];
          }
        }
        localStorage.setItem('lsc_active_tabs', JSON.stringify(tabs));
      } catch (e) {}
    };

    updateHeartbeat();
    const heartbeatInterval = setInterval(updateHeartbeat, 12000);

    const handleTabUnload = () => {
      try {
        const raw = localStorage.getItem('lsc_active_tabs');
        const tabs = raw ? JSON.parse(raw) : {};
        delete tabs[tabId];
        const currentTime = Date.now();
        const alive = Object.values(tabs).filter((ts) => currentTime - ts < 30000);
        if (alive.length === 0) {
          // All tabs closed -> mark closure timestamp
          localStorage.setItem('lsc_all_tabs_closed_at', currentTime.toString());
        }
        localStorage.setItem('lsc_active_tabs', JSON.stringify(tabs));
      } catch (e) {}
    };

    window.addEventListener('beforeunload', handleTabUnload);
    window.addEventListener('pagehide', handleTabUnload);

    return () => {
      clearInterval(heartbeatInterval);
      window.removeEventListener('beforeunload', handleTabUnload);
      window.removeEventListener('pagehide', handleTabUnload);
    };
  }, []);

  // 1-Hour Inactivity Activity Tracker
  useEffect(() => {
    if (typeof window === 'undefined') return;

    let lastRecord = 0;
    const recordActivity = () => {
      const now = Date.now();
      if (now - lastRecord > 10000) {
        lastRecord = now;
        localStorage.setItem('lsc_last_activity', now.toString());
      }
    };

    const checkInactivity = () => {
      const token = api.getToken();
      if (!token) return;

      const lastActive = parseInt(localStorage.getItem('lsc_last_activity') || '0', 10);
      const now = Date.now();
      if (lastActive > 0 && now - lastActive >= INACTIVITY_TIMEOUT_MS) {
        handleInactivityLogout();
      }
    };

    const activityEvents = ['mousedown', 'mousemove', 'keydown', 'scroll', 'touchstart', 'click'];
    activityEvents.forEach((evt) => {
      window.addEventListener(evt, recordActivity, { passive: true });
    });

    const intervalId = setInterval(checkInactivity, 15000);

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        checkInactivity();
      }
    };
    window.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('focus', checkInactivity);

    return () => {
      activityEvents.forEach((evt) => {
        window.removeEventListener(evt, recordActivity);
      });
      clearInterval(intervalId);
      window.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('focus', checkInactivity);
    };
  }, [handleInactivityLogout]);

  useEffect(() => {
    // Instant hydration from local storage so portals render immediately (<= 100ms LCP)
    // while refreshUser() validates the session in the background.
    const cachedUser = api.getUser();
    if (cachedUser) {
      setUser(cachedUser);
      setLoading(false);
    }
    refreshUser();
  }, []);

  async function refreshUser() {
    const token = api.getToken();
    if (!token) {
      setLoading(false);
      return;
    }

    try {
      const res = await api.get('/auth/me');
      if (res.success && res.data) {
        const u = res.data;
        const isBranchOrAdmin = ['SUPER_ADMIN', 'ADMIN', 'BRANCH_ADMIN'].includes(u.role);
        const profile = isBranchOrAdmin
          ? (u.adminProfile || u.staffProfile || u.teacherProfile || u.studentProfile || {})
          : (u.studentProfile || u.teacherProfile || u.adminProfile || {});
        const userData = {
          id: u.id,
          email: u.email,
          role: u.role,
          status: u.status,
          name: profile.fullName || u.email,
          studentId: isBranchOrAdmin ? null : (u.studentProfile?.studentId || null),
          approvalStatus: isBranchOrAdmin ? u.status : (u.studentProfile?.approvalStatus || u.status),
          classLevel: isBranchOrAdmin ? null : (u.studentProfile?.classLevel || null),
          studentProfile: isBranchOrAdmin ? null : u.studentProfile,
          teacherProfile: u.teacherProfile,
          adminProfile: u.adminProfile,
          staffProfile: u.staffProfile,
          branchId: u.branchId,
          branch: u.branch,
        };
        setUser(userData);
        api.setUser(userData);
        if (typeof window !== 'undefined' && !localStorage.getItem('lsc_login_session_id')) {
          localStorage.setItem('lsc_login_session_id', `ls_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`);
        }
      }
    } catch (err) {
      // If token is invalid or expired
      if (err.status === 401) {
        api.setToken(null);
        api.setUser(null);
        setUser(null);
      }
    } finally {
      setLoading(false);
    }
  }

  async function login(identifier, password, userType) {
    try {
      const res = await api.post('/auth/login', {
        identifier,
        password,
        ...(userType ? { userType } : {}),
      });
      if (res.success && res.data) {
        const u = res.data.user;
        const isBranchOrAdmin = ['SUPER_ADMIN', 'ADMIN', 'BRANCH_ADMIN'].includes(u.role);
        const profile = isBranchOrAdmin
          ? (u.adminProfile || u.staffProfile || u.teacherProfile || u.studentProfile || {})
          : (u.studentProfile || u.teacherProfile || u.adminProfile || {});
        const displayName = profile.fullName || u.name || u.email;

        // Trigger situation-tailored login micro-animation
        setAuthTransition({
          active: true,
          type: 'LOGIN',
          title: 'Welcome Back!',
          userName: displayName,
          message: 'Authentication confirmed. Initializing your secure portal...',
        });

        // Allow smooth animation playback (~750ms)
        await new Promise((resolve) => setTimeout(resolve, 750));

        api.invalidateCache();
        api.setToken(res.data.accessToken);
        api.setUser(res.data.user);
        setUser(res.data.user);
        if (typeof window !== 'undefined') {
          localStorage.setItem('lsc_login_session_id', `ls_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`);
          window.dispatchEvent(new Event('lsc:auth-changed'));
        }

        // Check if redirect query parameter exists
        let redirectTarget = null;
        if (typeof window !== 'undefined') {
          const params = new URLSearchParams(window.location.search);
          redirectTarget = params.get('redirect');
        }

        const isBranchAdmin = res.data.user.role === 'BRANCH_ADMIN';
        const isAdminRole = ['SUPER_ADMIN', 'ADMIN', 'BRANCH_STAFF', 'EXAM_CONTROLLER', 'TEACHER'].includes(res.data.user.role);

        if (redirectTarget && redirectTarget.startsWith('/')) {
          if (redirectTarget.startsWith('/admin') && !isAdminRole && !isBranchAdmin) {
            router.push('/student/dashboard');
          } else if (redirectTarget.startsWith('/branch-admin') && !isBranchAdmin && res.data.user.role !== 'SUPER_ADMIN') {
            router.push(isAdminRole ? '/admin/dashboard' : '/student/dashboard');
          } else {
            router.push(redirectTarget);
          }
        } else if (isBranchAdmin) {
          router.push('/branch-admin/dashboard');
        } else if (isAdminRole) {
          router.push('/admin/dashboard');
        } else {
          router.push('/student/dashboard');
        }

        // Clean up transition overlay
        setTimeout(() => {
          setAuthTransition({ active: false, type: null, title: '', message: '', userName: '' });
        }, 600);

        return { success: true };
      }
    } catch (err) {
      return { success: false, message: err.message || 'Login failed.' };
    }
  }

  async function register(registrationData) {
    try {
      const res = await api.post('/auth/register', registrationData);
      return res;
    } catch (err) {
      throw err;
    }
  }

  async function logout() {
    try {
      // Trigger situation-tailored logout micro-animation
      setAuthTransition({
        active: true,
        type: 'LOGOUT',
        title: 'Signing Out Safely',
        message: 'Securing your session credentials and clearing authentication state...',
      });

      // Show smooth exit animation while notifying the server
      await Promise.all([
        api.post('/auth/logout').catch(() => {}),
        new Promise((resolve) => setTimeout(resolve, 700)),
      ]);
    } catch (e) {
      // ignore
    } finally {
      api.invalidateCache();
      api.setToken(null);
      api.setUser(null);
      setUser(null);
      if (typeof window !== 'undefined') {
        localStorage.removeItem('lsc_login_session_id');
        window.dispatchEvent(new Event('lsc:auth-changed'));
      }
      router.push('/login');
      setTimeout(() => {
        setAuthTransition({ active: false, type: null, title: '', message: '', userName: '' });
      }, 500);
    }
  }

  return (
    <AuthContext.Provider
      value={{
        user,
        role: user?.role || null,
        isAuthenticated: !!user,
        loading,
        login,
        register,
        logout,
        refreshUser,
      }}
    >
      {children}
      <AuthTransitionOverlay {...authTransition} />
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
