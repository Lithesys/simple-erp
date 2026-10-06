'use client';

import { useEffect, useState } from 'react';
import { getUserPermissions } from '@/lib/auth';
import { PurchaseManagement } from '@/components/purchase-management';

export default function PurchasePage() {
  const [access, setAccess] = useState<Awaited<ReturnType<typeof getUserPermissions>>>(null);
  useEffect(() => { getUserPermissions().then(setAccess); }, []);
  if (!access) return <div className="muted">Đang tải quyền truy cập…</div>;
  if (!access.can('purchases.manage')) return <div className="alert">Tài khoản không có quyền quản lý nhập hàng.</div>;
  return <PurchaseManagement />;
}
