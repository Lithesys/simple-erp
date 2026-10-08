"use client";

import { AppButton } from "@/components/app-button";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import {
  BadgeDollarSign,
  Boxes,
  ChartNoAxesCombined,
  ClipboardList,
  LogOut,
  type LucideIcon,
  Shield,
  ShoppingBag,
  UserRound,
  Users,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { getUserPermissions } from "@/lib/auth";
import {
  canAccessPage,
  canPerformAction,
  type PageAccessKey,
} from "@/lib/access-control";
import { LoadingSkeleton } from "@/components/loading-skeleton";
import { PosOrderTabs } from "@/components/pos-order-tabs";

const nav: {
  href: string;
  label: string;
  icon: LucideIcon;
  page: PageAccessKey;
}[] = [
  {
    href: "/dashboard",
    label: "Tổng quan",
    icon: ChartNoAxesCombined,
    page: "dashboard",
  },
  {
    href: "/management/products",
    label: "Hàng hóa",
    icon: Boxes,
    page: "products",
  },
  {
    href: "/management/purchase",
    label: "Nhập hàng",
    icon: ShoppingBag,
    page: "purchase",
  },
  {
    href: "/management/customers",
    label: "Khách hàng",
    icon: UserRound,
    page: "customers",
  },
  {
    href: "/management/price-lists",
    label: "Bảng giá",
    icon: BadgeDollarSign,
    page: "priceLists",
  },
  {
    href: "/management/orders",
    label: "Đơn hàng",
    icon: ClipboardList,
    page: "orders",
  },
  {
    href: "/management/accounts",
    label: "Tài khoản",
    icon: Users,
    page: "accounts",
  },
  { href: "/management/roles", label: "Vai trò", icon: Shield, page: "roles" },
];

export function AppFrame({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [access, setAccess] = useState<
    Awaited<ReturnType<typeof getUserPermissions>> | undefined
  >();
  const supabase = createClient();

  useEffect(() => {
    let active = true;
    getUserPermissions().then((value) => {
      if (active) {
        setAccess(value);
        if (!value) router.replace("/login");
      }
    });
    const { data: listener } = supabase.auth.onAuthStateChange(() => {
      getUserPermissions().then((value) => {
        if (active) {
          setAccess(value);
          if (!value) router.replace("/login");
        }
      });
    });
    return () => {
      active = false;
      listener.subscription.unsubscribe();
    };
  }, [router, supabase]);

  if (!access)
    return (
      <div className="main">
        <LoadingSkeleton rows={7} />
      </div>
    );

  const isPos = pathname === "/pos";
  const canSell = canPerformAction("pos.sell", access.permissions);
  const accessibleNav = nav.filter((item) =>
    canAccessPage(item.page, access.permissions),
  );
  const managementHref = accessibleNav[0]?.href || "/account";
  return (
    <div className={`app-shell${isPos ? " pos-shell" : ""}`}>
      <header className="topbar no-print">
        <div className="topbar-leading">
          <Link href={canSell ? "/pos" : managementHref} className="brand">
            <span className="brand-mark">
              <Boxes size={18} />
            </span>
            <span>LAN DUY LINH</span>
          </Link>
          {isPos && canSell && <PosOrderTabs />}
        </div>
        <nav className="workspace-switch" aria-label="Khu vực làm việc">
          {canSell && (
            <Link href="/pos" aria-current={isPos ? "page" : undefined}>
              Bán hàng
            </Link>
          )}
          <Link
            href={managementHref}
            aria-current={!isPos ? "page" : undefined}
          >
            Quản lý
          </Link>
        </nav>
        <div className="topbar-right">
          <Link href="/account" className="header-account">
            <UserRound size={16} />
            <span>{access.name}</span>
          </Link>
          <span className="user-role">{access.role}</span>
          <AppButton variant="ghost"
            className="logout-button"
            title="Đăng xuất"
            onClick={async () => {
              await supabase.auth.signOut();
              router.replace("/login");
            }}
          >
            <LogOut size={17} />
            <span>Đăng xuất</span>
          </AppButton>
        </div>
      </header>
      {!isPos && (
        <nav className="primary-nav no-print" aria-label="Điều hướng chính">
          {accessibleNav.map(({ href, label }) => (
            <Link
              key={href}
              href={href}
              aria-current={
                pathname === href || pathname.startsWith(href + "/")
                  ? "page"
                  : undefined
              }
              className={`primary-nav-link ${pathname === href || pathname.startsWith(href + "/") ? "active" : ""}`}
            >
              <span>{label}</span>
            </Link>
          ))}
        </nav>
      )}
      {pathname === "/pos" ? (
        children
      ) : (
        <main className="main">{children}</main>
      )}
    </div>
  );
}
