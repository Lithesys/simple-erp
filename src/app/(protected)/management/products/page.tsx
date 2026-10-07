'use client';

import { useEffect, useState } from 'react';
import { ProductManagement } from '@/components/product-management';
import { getUserPermissions } from '@/lib/auth';
import { LoadingSkeleton } from '@/components/loading-skeleton';

export default function ProductsPage() {
  const [access, setAccess] = useState<Awaited<ReturnType<typeof getUserPermissions>>>(null);
  useEffect(() => { getUserPermissions().then(setAccess); }, []);
  if (!access) return <LoadingSkeleton rows={8} />;
  if (!access.can('products.read')) return <div className="alert">Tài khoản không có quyền xem hàng hóa.</div>;
  return <ProductManagement canCreate={access.can('products.create')} canUpdate={access.can('products.update')} canViewCost={access.can('products.cost.read')} canArchive={access.can('products.archive')} />;
}
