// ============================================================
// LSC ExamHub - Super Admin Route Group Layout
// ============================================================

'use client';

import React from 'react';
import AdminPortalShell from '../../components/layout/AdminPortalShell';

const SUPER_ADMIN_ROLES = ['SUPER_ADMIN'];

export default function SuperAdminLayout({ children }) {
  return <AdminPortalShell allowedRoles={SUPER_ADMIN_ROLES}>{children}</AdminPortalShell>;
}
