'use client';

import { useEffect, useState } from 'react';
import { getUserPermissions } from '@/lib/auth';
import { LoadingSkeleton } from '@/components/loading-skeleton';
import { PurchaseManagement } from '@/components/purchase-management';

export default function PurchasePage() {
  const [access, setAccess] = useState<Awaited<ReturnType<typeof getUserPermissions>>>(null);
  useEffect(() => { getUserPermissions().then(setAccess); }, []);
  if (!access) return <LoadingSkeleton rows={5} />;
  if (!access.can('purchases.manage')) return <div className="alert">Tài khoản không có quyền quản lý nhập hàng.</div>;
  return <PurchaseManagement />;
}
