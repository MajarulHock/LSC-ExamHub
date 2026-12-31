// ============================================================
// LSC ExamHub - App Providers Wrapper
// ============================================================

'use client';

import React from 'react';
import { AuthProvider } from '../../context/AuthContext';
import { SiteConfigProvider } from '../../context/SiteConfigContext';
import AnnouncementPopupManager from '../announcements/AnnouncementPopupManager';
import WebMcpAgentBridge from './WebMcpAgentBridge';
import ToastHost from '../ui/ToastHost';

export default function AppProviders({ children }) {
  return (
    <SiteConfigProvider>
      <AuthProvider>
        {children}
        <ToastHost />
        <AnnouncementPopupManager />
        <WebMcpAgentBridge />
      </AuthProvider>
    </SiteConfigProvider>
  );
}
