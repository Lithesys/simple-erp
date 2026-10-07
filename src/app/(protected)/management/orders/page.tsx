'use client';

import { useEffect, useState } from 'react';
import { getUserPermissions } from '@/lib/auth';
import { OrdersManagement } from '@/components/orders-management';
import { LoadingSkeleton } from '@/components/loading-skeleton';

export default function OrdersPage() {
  const [access, setAccess] = useState<Awaited<ReturnType<typeof getUserPermissions>>>(null);
  useEffect(() => { getUserPermissions().then(setAccess); }, []);
  if (!access) return <LoadingSkeleton rows={6} />;
  if (!access.can('orders.read_own') && !access.can('orders.read_all')) return <div className="alert">Tài khoản không có quyền xem đơn hàng.</div>;
  return <OrdersManagement canReadAll={access.can('orders.read_all')} canDelete={access.can('orders.delete')} canEdit={access.can('orders.edit')} canSearchCustomers={access.can('customers.read') || access.can('customers.manage') || access.can('sales.create')} userId={access.user.id} />;
}
