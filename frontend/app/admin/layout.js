// ============================================================
// LSC ExamHub - Admin Route Group Layout
// ============================================================

'use client';

import React from 'react';
import AdminPortalShell from '../../components/layout/AdminPortalShell';

const ADMIN_PORTAL_ROLES = ['SUPER_ADMIN', 'ADMIN', 'TEACHER', 'EXAM_CONTROLLER', 'BRANCH_STAFF', 'BRANCH_ADMIN'];

export default function AdminLayout({ children }) {
  return <AdminPortalShell allowedRoles={ADMIN_PORTAL_ROLES}>{children}</AdminPortalShell>;
}
