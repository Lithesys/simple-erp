'use client';

import { useEffect, useState } from 'react';
import { AppFrame } from '@/components/app-frame';
import { ProductManagement } from '@/components/product-management';
import { getUserPermissions } from '@/lib/auth';

export default function ProductsPage() {
  const [access, setAccess] = useState<Awaited<ReturnType<typeof getUserPermissions>>>(null);
  useEffect(() => { getUserPermissions().then(setAccess); }, []);
  if (!access) return <div className="muted">Đang tải quyền truy cập…</div>;
  if (!access.can('products.read')) return <div className="alert">Tài khoản không có quyền xem hàng hóa.</div>;
  return <ProductManagement canEdit={access.can('products.create') || access.can('products.update')} canViewCost={access.can('products.cost.read')} canArchive={access.can('products.archive')} />;
}
