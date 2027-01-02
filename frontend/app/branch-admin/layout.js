// ============================================================
// LSC ExamHub - Branch Admin Route Group Layout
// ============================================================

'use client';

import React from 'react';
import AdminPortalShell from '../../components/layout/AdminPortalShell';

const BRANCH_ADMIN_ROLES = ['BRANCH_ADMIN', 'SUPER_ADMIN'];

export default function BranchAdminLayout({ children }) {
  return <AdminPortalShell allowedRoles={BRANCH_ADMIN_ROLES}>{children}</AdminPortalShell>;
}
