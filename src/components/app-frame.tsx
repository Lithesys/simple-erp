'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { BadgeDollarSign, Boxes, ClipboardList, LogOut, Shield, ShoppingBag, ShoppingCart, UserRound, Users, type LucideIcon } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { getUserPermissions } from '@/lib/auth';
import type { Permission } from '@/lib/types';

const nav: { href: string; label: string; icon: LucideIcon; permission: Permission }[] = [
  { href: '/pos', label: 'Bán hàng', icon: ShoppingCart, permission: 'sales.create' },
  { href: '/management/products', label: 'Hàng hóa', icon: Boxes, permission: 'products.read' },
  { href: '/management/purchase', label: 'Nhập hàng', icon: ShoppingBag, permission: 'purchases.manage' },
  { href: '/management/customers', label: 'Khách hàng', icon: UserRound, permission: 'customers.read' },
  { href: '/management/price-lists', label: 'Bảng giá', icon: BadgeDollarSign, permission: 'price_lists.manage' },
  { href: '/management/orders', label: 'Đơn hàng', icon: ClipboardList, permission: 'orders.read_own' },
  { href: '/management/accounts', label: 'Tài khoản', icon: Users, permission: 'accounts.manage' },
  { href: '/management/roles', label: 'Vai trò', icon: Shield, permission: 'roles.manage' },
  { href: '/account', label: 'Tài khoản của tôi', icon: UserRound, permission: 'products.read' },
];

export function AppFrame({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [access, setAccess] = useState<Awaited<ReturnType<typeof getUserPermissions>> | undefined>();
  const supabase = createClient();

  useEffect(() => {
    let active = true;
    getUserPermissions().then((value) => { if (active) { setAccess(value); if (!value) router.replace('/login'); } });
    const { data: listener } = supabase.auth.onAuthStateChange(() => {
      getUserPermissions().then((value) => { if (active) { setAccess(value); if (!value) router.replace('/login'); } });
    });
    return () => { active = false; listener.subscription.unsubscribe(); };
  }, [router, supabase]);

  if (!access) return <div className="auth-page"><div className="muted">Đang kiểm tra tài khoản…</div></div>;

  return <div className="app-shell">
    <header className="topbar no-print">
      <Link href="/pos" className="brand" style={{ color: 'inherit', textDecoration: 'none' }}>
        <span className="brand-mark"><Boxes size={18} /></span><span>LAN DUY LINH</span>
      </Link>
      <nav className="header-nav">{nav.filter((item) => item.href !== '/account' && item.href !== '/pos' && (item.href === '/management/orders' ? access.can('orders.read_own') || access.can('orders.read_all') : (item.href === '/management/customers' ? access.can('customers.read') || access.can('customers.manage') || access.can('sales.create') : access.can(item.permission)))).map((item) => <Link key={item.href} href={item.href}>{item.label}</Link>)}</nav>
      <div className="topbar-right"><Link href="/account" className="header-account">{access.name}</Link><span className="badge" style={{ color: 'var(--surface)', background: 'var(--surface-overlay)' }}>{access.role}</span>
        <button className="btn btn-quiet" style={{ color: 'var(--surface)', padding: 0 }} title="Đăng xuất" onClick={async () => { await supabase.auth.signOut(); router.replace('/login'); }}><LogOut size={17} /></button>
      </div>
    </header>
    {pathname === '/pos' ? children : <div className="layout">
      <aside className="sidebar no-print"><div className="nav-label">Cửa hàng</div>
        {nav.filter((item) => item.href === '/account' || (item.href === '/management/orders' ? access.can('orders.read_own') || access.can('orders.read_all') : (item.href === '/management/customers' ? access.can('customers.read') || access.can('customers.manage') || access.can('sales.create') : access.can(item.permission)))).map(({ href, label, icon: Icon }) =>
          <Link key={href} href={href} className={`nav-link ${pathname === href || pathname.startsWith(href + '/') ? 'active' : ''}`}><Icon size={18} /><span>{label}</span></Link>)}
      </aside>
      <main className="main">{children}</main>
    </div>}
  </div>;
}
