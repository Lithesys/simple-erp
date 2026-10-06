'use client';

import { useEffect, useState } from 'react';
import { getUserPermissions } from '@/lib/auth';
import { OrdersManagement } from '@/components/orders-management';

export default function OrdersPage() {
  const [access, setAccess] = useState<Awaited<ReturnType<typeof getUserPermissions>>>(null);
  useEffect(() => { getUserPermissions().then(setAccess); }, []);
  if (!access) return <div className="muted">Đang tải quyền truy cập…</div>;
  if (!access.can('orders.read_own') && !access.can('orders.read_all')) return <div className="alert">Tài khoản không có quyền xem đơn hàng.</div>;
  return <OrdersManagement canReadAll={access.can('orders.read_all')} canDelete={access.can('orders.delete')} userId={access.user.id} />;
}
