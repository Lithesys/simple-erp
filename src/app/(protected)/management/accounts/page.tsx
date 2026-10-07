'use client';

import { useEffect, useState } from 'react';
import { AccountManagement } from '@/components/account-management';
import { getUserPermissions } from '@/lib/auth';
import { LoadingSkeleton } from '@/components/loading-skeleton';

export default function AccountsPage() {
  const [access, setAccess] = useState<Awaited<ReturnType<typeof getUserPermissions>>>(null);
  useEffect(() => { getUserPermissions().then(setAccess); }, []);
  if (!access) return <LoadingSkeleton rows={5} />;
  if (!access.can('accounts.manage')) return <div className="alert">Tài khoản không có quyền quản lý tài khoản.</div>;
  return <AccountManagement />;
}
