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
import { PwaInstallProvider } from './PwaInstallProvider';

export default function AppProviders({ children }) {
  return (
    <SiteConfigProvider>
      <AuthProvider>
        <PwaInstallProvider>
          {children}
          <ToastHost />
          <AnnouncementPopupManager />
          <WebMcpAgentBridge />
        </PwaInstallProvider>
      </AuthProvider>
    </SiteConfigProvider>
  );
}
