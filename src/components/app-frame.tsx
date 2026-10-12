"use client";

import { AppButton } from "@/components/app-button";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Boxes, LogOut, UserRound } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { getUserPermissions } from "@/lib/auth";
import {
  canAccessPage,
  canPerformAction,
  type PageAccessKey,
} from "@/lib/access-control";
import { LoadingSkeleton } from "@/components/loading-skeleton";
import { PosOrderTabs } from "@/components/pos-order-tabs";

type NavChild = {
  href: string;
  label: string;
  page: PageAccessKey;
};

const nav: { label: string; children: NavChild[] }[] = [
  {
    label: "Tổng quan",
    children: [
      { href: "/dashboard", label: "Trang tổng quan", page: "dashboard" },
    ],
  },
  {
    label: "Hàng hóa",
    children: [
      {
        href: "/management/products",
        label: "Danh sách hàng hóa",
        page: "products",
      },
      {
        href: "/management/purchase",
        label: "Danh sách nhập hàng",
        page: "purchase",
      },
      {
        href: "/management/price-lists",
        label: "Quản lý bảng giá",
        page: "priceLists",
      },
    ],
  },
  {
    label: "Khách hàng",
    children: [
      {
        href: "/management/customers",
        label: "Danh sách khách hàng",
        page: "customers",
      },
      { href: "/debt", label: "Quản lý nợ", page: "debt" },
    ],
  },
  {
    label: "Đơn hàng",
    children: [
      {
        href: "/management/orders",
        label: "Danh sách đơn hàng",
        page: "orders",
      },
    ],
  },
  {
    label: "Tài khoản",
    children: [
      { href: "/management/accounts", label: "Tài khoản", page: "accounts" },
    ],
  },
  {
    label: "Vai trò",
    children: [{ href: "/management/roles", label: "Vai trò", page: "roles" }],
  },
];

export function AppFrame({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [access, setAccess] = useState<
    Awaited<ReturnType<typeof getUserPermissions>> | undefined
  >();
  const [openMenu, setOpenMenu] = useState<string | null>(null);
  const supabase = createClient();

  useEffect(() => {
    const pageTitle =
      pathname === "/pos"
        ? "Bán hàng"
        : pathname === "/account"
          ? "Tài khoản cá nhân"
          : nav
              .flatMap((item) => item.children)
              .find(
                ({ href }) =>
                  pathname === href || pathname.startsWith(`${href}/`),
              )?.label;
    document.title = pageTitle ? `${pageTitle} · Lan Duy Linh` : "Lan Duy Linh";
  }, [pathname]);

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

  useEffect(() => {
    if (!openMenu) return;
    function closeOutside(event: PointerEvent) {
      if (!(event.target as Element | null)?.closest(".primary-nav-group"))
        setOpenMenu(null);
    }
    function closeOnEscape(event: KeyboardEvent) {
      if (event.key === "Escape") setOpenMenu(null);
    }
    window.addEventListener("pointerdown", closeOutside);
    window.addEventListener("keydown", closeOnEscape);
    return () => {
      window.removeEventListener("pointerdown", closeOutside);
      window.removeEventListener("keydown", closeOnEscape);
    };
  }, [openMenu]);

  if (!access)
    return (
      <div className="main">
        <LoadingSkeleton rows={7} />
      </div>
    );

  const isPos = pathname === "/pos";
  const canSell = canPerformAction("pos.sell", access.permissions);
  const accessibleNav = nav
    .map((item) => ({
      ...item,
      children: item.children.filter((child) =>
        canAccessPage(child.page, access.permissions),
      ),
    }))
    .filter((item) => item.children.length > 0);
  const managementHref = accessibleNav[0]?.children[0]?.href || "/account";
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
          <AppButton
            variant="ghost"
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
          {accessibleNav.map(({ label, children }) => {
            const active = children.some(
              ({ href }) =>
                pathname === href || pathname.startsWith(href + "/"),
            );
            const menuId = `primary-nav-menu-${label.replace(/\W+/g, "-").toLowerCase()}`;
            const expanded = openMenu === label;
            return (
              <div
                key={label}
                className="primary-nav-group"
                onMouseEnter={() => setOpenMenu(label)}
                onMouseLeave={() =>
                  setOpenMenu((current) => (current === label ? null : current))
                }
                onFocus={() => setOpenMenu(label)}
              >
                <button
                  type="button"
                  className={`primary-nav-link${active ? " active" : ""}`}
                  aria-haspopup="menu"
                  aria-expanded={expanded}
                  aria-controls={menuId}
                  onClick={() =>
                    setOpenMenu((current) => (current === label ? null : label))
                  }
                >
                  <span>{label}</span>
                </button>
                {expanded && (
                  <div
                    id={menuId}
                    className="primary-nav-menu"
                    role="menu"
                    aria-label={`${label} menu`}
                  >
                    <section className="primary-nav-menu-section">
                      <h2>{label}</h2>
                      <div className="primary-nav-menu-links">
                        {children.map(({ href, label: childLabel }) => (
                          <Link
                            key={href}
                            href={href}
                            role="menuitem"
                            aria-current={
                              pathname === href ||
                              pathname.startsWith(href + "/")
                                ? "page"
                                : undefined
                            }
                            onClick={() => setOpenMenu(null)}
                          >
                            {childLabel}
                          </Link>
                        ))}
                      </div>
                    </section>
                  </div>
                )}
              </div>
            );
          })}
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
