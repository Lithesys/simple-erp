'use client';

import { useEffect, useState } from 'react';
import { CustomerManagement } from '@/components/customer-management';
import { getUserPermissions } from '@/lib/auth';

export default function CustomersPage() {
  const [access, setAccess] = useState<Awaited<ReturnType<typeof getUserPermissions>>>(null);
  useEffect(() => { getUserPermissions().then(setAccess); }, []);
  if (!access) return <div className="muted">Đang tải quyền truy cập…</div>;
  if (!access.can('customers.read') && !access.can('customers.manage') && !access.can('sales.create')) return <div className="alert">Tài khoản không có quyền xem khách hàng.</div>;
  return <CustomerManagement canManage={access.can('customers.manage')} />;
}
