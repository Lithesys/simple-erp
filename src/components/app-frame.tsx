"use client";

import { AppButton } from "@/components/app-button";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  Boxes,
  LayoutDashboard,
  LogOut,
  Menu,
  MoreHorizontal,
  Package,
  ReceiptText,
  ShoppingCart,
  UserRound,
  type LucideIcon,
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
import { APP_NAVIGATION_START_EVENT } from "@/lib/navigation-progress";
import {
  getResponsiveRoute,
  toDesktopRoute,
  toMobileRoute,
} from "@/lib/mobile-routes";

type NavChild = {
  href: string;
  label: string;
  page: PageAccessKey;
};

type MobileNavItem = {
  href: string;
  label: string;
  icon: LucideIcon;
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
  const [navigationPending, setNavigationPending] = useState(false);
  const navigationPendingRef = useRef(false);
  const navigationStartPathRef = useRef(pathname);
  const navigationStartedAtRef = useRef(0);
  const navigationFallbackTimerRef = useRef<number | null>(null);
  const [openMenu, setOpenMenu] = useState<string | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const mobileMenuTriggerRef = useRef<HTMLButtonElement>(null);
  const mobileMoreButtonRef = useRef<HTMLButtonElement>(null);
  const mobileMoreCloseRef = useRef<HTMLButtonElement>(null);
  const mobileMenuWasOpenRef = useRef(false);
  const mobileMenuRestoreRef = useRef<HTMLButtonElement | null>(null);
  const supabase = createClient();
  const isMobileRoute = pathname.startsWith("/mobile/");
  const desktopPathname = toDesktopRoute(pathname);

  const finishNavigationFeedback = useCallback(() => {
    navigationPendingRef.current = false;
    if (navigationFallbackTimerRef.current !== null) {
      window.clearTimeout(navigationFallbackTimerRef.current);
      navigationFallbackTimerRef.current = null;
    }
    setNavigationPending(false);
  }, []);

  const beginNavigationFeedback = useCallback(() => {
    if (!isMobileRoute || navigationPendingRef.current) return;

    navigationPendingRef.current = true;
    navigationStartPathRef.current = pathname;
    navigationStartedAtRef.current = Date.now();
    setNavigationPending(true);

    navigationFallbackTimerRef.current = window.setTimeout(
      finishNavigationFeedback,
      10_000,
    );
  }, [finishNavigationFeedback, isMobileRoute, pathname]);

  useEffect(() => {
    window.addEventListener(
      APP_NAVIGATION_START_EVENT,
      beginNavigationFeedback,
    );
    window.addEventListener("popstate", beginNavigationFeedback);
    return () => {
      window.removeEventListener(
        APP_NAVIGATION_START_EVENT,
        beginNavigationFeedback,
      );
      window.removeEventListener("popstate", beginNavigationFeedback);
    };
  }, [beginNavigationFeedback]);

  useEffect(() => {
    if (
      !navigationPendingRef.current ||
      pathname === navigationStartPathRef.current
    ) {
      return;
    }

    const minimumVisibleMs = 180;
    const elapsedMs = Date.now() - navigationStartedAtRef.current;
    const timeout = window.setTimeout(
      finishNavigationFeedback,
      Math.max(0, minimumVisibleMs - elapsedMs),
    );

    return () => window.clearTimeout(timeout);
  }, [finishNavigationFeedback, pathname]);

  useEffect(() => {
    const pageTitle =
      desktopPathname === "/pos"
        ? "Bán hàng"
        : desktopPathname === "/account"
          ? "Tài khoản cá nhân"
          : nav
              .flatMap((item) => item.children)
              .find(
                ({ href }) =>
                  desktopPathname === href ||
                  desktopPathname.startsWith(`${href}/`),
              )?.label;
    document.title = pageTitle ? `${pageTitle} · Lan Duy Linh` : "Lan Duy Linh";
  }, [desktopPathname]);

  useEffect(() => {
    const viewport = window.matchMedia("(max-width: 720px)");
    const synchronizeRoute = () => {
      const nextPath = getResponsiveRoute(pathname, viewport.matches);
      if (nextPath && nextPath !== pathname) {
        router.replace(
          `${nextPath}${window.location.search}${window.location.hash}`,
        );
      }
    };

    synchronizeRoute();
    viewport.addEventListener("change", synchronizeRoute);
    return () => viewport.removeEventListener("change", synchronizeRoute);
  }, [pathname, router]);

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
    if (!openMenu && !mobileMenuOpen) return;
    function closeOutside(event: PointerEvent) {
      if (
        openMenu &&
        !(event.target as Element | null)?.closest(".primary-nav-group")
      )
        setOpenMenu(null);
    }
    function closeOnEscape(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setOpenMenu(null);
        setMobileMenuOpen(false);
      }
    }
    window.addEventListener("pointerdown", closeOutside);
    window.addEventListener("keydown", closeOnEscape);
    return () => {
      window.removeEventListener("pointerdown", closeOutside);
      window.removeEventListener("keydown", closeOnEscape);
    };
  }, [openMenu, mobileMenuOpen]);

  useEffect(() => {
    if (mobileMenuOpen) {
      mobileMoreCloseRef.current?.focus();
    } else if (mobileMenuWasOpenRef.current) {
      mobileMenuRestoreRef.current?.focus();
    }
    mobileMenuWasOpenRef.current = mobileMenuOpen;
  }, [mobileMenuOpen]);

  if (!access)
    return (
      <div className="main">
        <LoadingSkeleton rows={7} />
      </div>
    );

  const isPos = desktopPathname === "/pos";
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
  const allAccessibleLinks = accessibleNav.flatMap(({ children }) => children);
  const findAccessiblePage = (page: PageAccessKey) =>
    allAccessibleLinks.find((child) => child.page === page);
  const mobileNavItems: MobileNavItem[] = [
    ...(canSell
      ? [{ href: "/pos", label: "Bán hàng", icon: ShoppingCart }]
      : []),
    ...(findAccessiblePage("dashboard")
      ? [
          {
            href: "/dashboard",
            label: "Tổng quan",
            icon: LayoutDashboard,
          },
        ]
      : []),
    ...(findAccessiblePage("products")
      ? [{ href: "/management/products", label: "Hàng hóa", icon: Package }]
      : []),
    ...(findAccessiblePage("orders")
      ? [{ href: "/management/orders", label: "Đơn hàng", icon: ReceiptText }]
      : []),
  ].slice(0, 4);
  const currentPageLabel =
    (desktopPathname === "/pos" && "Bán hàng") ||
    (desktopPathname === "/account" && "Tài khoản cá nhân") ||
    allAccessibleLinks.find(
      ({ href }) =>
        desktopPathname === href || desktopPathname.startsWith(`${href}/`),
    )?.label ||
    "Lan Duy Linh";
  const currentPageIsInMobileNav = mobileNavItems.some(
    ({ href }) =>
      desktopPathname === href || desktopPathname.startsWith(`${href}/`),
  );

  function handleShellNavigationClick(
    event: React.MouseEvent<HTMLDivElement>,
  ) {
    if (
      !isMobileRoute ||
      event.defaultPrevented ||
      event.button !== 0 ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey
    ) {
      return;
    }

    const target = event.target;
    if (!(target instanceof Element)) return;

    const link = target.closest<HTMLAnchorElement>("a[href]");
    if (
      !link ||
      link.hasAttribute("download") ||
      (link.target && link.target !== "_self")
    ) {
      return;
    }

    const destination = new URL(link.href, window.location.href);
    if (
      destination.origin === window.location.origin &&
      destination.pathname !== window.location.pathname
    ) {
      beginNavigationFeedback();
    }
  }

  return (
    <div
      className={`app-shell${isPos ? " pos-shell" : ""}${isMobileRoute ? " mobile-route" : ""}`}
      aria-busy={navigationPending}
      onClickCapture={handleShellNavigationClick}
    >
      <header
        className="topbar no-print"
        inert={mobileMenuOpen || navigationPending}
      >
        <div className="topbar-leading">
          <Link
            href={
              isMobileRoute
                ? toMobileRoute(canSell ? "/pos" : managementHref)!
                : canSell
                  ? "/pos"
                  : managementHref
            }
            className="brand brand-home"
            aria-label="Lan Duy Linh"
          >
            <span className="brand-mark">
              <Boxes size={18} />
            </span>
            <span>LAN DUY LINH</span>
          </Link>
          <AppButton
            variant="ghost"
            type="button"
            className="mobile-menu-trigger brand-mobile-menu-trigger"
            ref={mobileMenuTriggerRef}
            aria-label={
              mobileMenuOpen ? "Đóng điều hướng chính" : "Mở điều hướng chính"
            }
            aria-expanded={mobileMenuOpen}
            aria-controls="mobile-more-menu"
            onClick={() => {
              mobileMenuRestoreRef.current = mobileMenuTriggerRef.current;
              setOpenMenu(null);
              setMobileMenuOpen((current) => !current);
            }}
          >
            <Menu size={20} aria-hidden="true" />
          </AppButton>
          <span className="mobile-route-title" aria-hidden="true">
            {currentPageLabel}
          </span>
          {isPos && canSell && <PosOrderTabs />}
        </div>
        <nav className="workspace-switch" aria-label="Khu vực làm việc">
          {canSell && (
            <Link
              href={isMobileRoute ? toMobileRoute("/pos")! : "/pos"}
              aria-current={isPos ? "page" : undefined}
            >
              Bán hàng
            </Link>
          )}
          <Link
            href={
              isMobileRoute ? toMobileRoute(managementHref)! : managementHref
            }
            aria-current={!isPos ? "page" : undefined}
          >
            Quản lý
          </Link>
        </nav>
        <div className="topbar-right">
          <Link
            href={isMobileRoute ? toMobileRoute("/account")! : "/account"}
            className="header-account"
            aria-label={`Tài khoản của ${access.name}`}
          >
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
        <nav
          className="primary-nav no-print"
          aria-label="Điều hướng chính"
          inert={mobileMenuOpen || navigationPending}
        >
          {accessibleNav.map(({ label, children }) => {
            const active = children.some(
              ({ href }) =>
                desktopPathname === href ||
                desktopPathname.startsWith(href + "/"),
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
                            href={isMobileRoute ? toMobileRoute(href)! : href}
                            role="menuitem"
                            aria-current={
                              desktopPathname === href ||
                              desktopPathname.startsWith(href + "/")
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
      {isPos ? (
        <div className="pos-content" inert={mobileMenuOpen || navigationPending}>
          {children}
        </div>
      ) : (
        <main className="main" inert={mobileMenuOpen || navigationPending}>
          {children}
        </main>
      )}
      {isMobileRoute && navigationPending && (
        <>
          <div
            className="mobile-route-transition-backdrop"
            aria-hidden="true"
          />
          <div
            className="mobile-route-progress"
            role="progressbar"
            aria-label="Đang chuyển trang"
          />
        </>
      )}
      <div
        className="mobile-navigation no-print"
        inert={navigationPending}
      >
        <button
          type="button"
          className="mobile-menu-backdrop"
          aria-label="Đóng menu điều hướng"
          tabIndex={-1}
          hidden={!mobileMenuOpen}
          onClick={() => setMobileMenuOpen(false)}
        />
        <div
          id="mobile-more-menu"
          className="mobile-more-menu"
          role="dialog"
          aria-modal="true"
          aria-label="Điều hướng"
          hidden={!mobileMenuOpen}
          onKeyDown={(event) => {
            if (event.key !== "Tab") return;
            const focusable = Array.from(
              event.currentTarget.querySelectorAll<HTMLElement>(
                "a[href], button:not([disabled])",
              ),
            );
            const first = focusable[0];
            const last = focusable.at(-1);
            if (event.shiftKey && first && document.activeElement === first) {
              event.preventDefault();
              last?.focus();
            } else if (
              !event.shiftKey &&
              last &&
              document.activeElement === last
            ) {
              event.preventDefault();
              first?.focus();
            }
          }}
        >
          <div className="mobile-more-heading">
            <div>
              <strong>Điều hướng</strong>
              <span>Truy cập nhanh các khu vực</span>
            </div>
            <button
              type="button"
              className="mobile-more-close"
              ref={mobileMoreCloseRef}
              aria-label="Đóng menu điều hướng"
              onClick={() => setMobileMenuOpen(false)}
            >
              <span aria-hidden="true">×</span>
            </button>
          </div>
          <nav className="mobile-more-groups" aria-label="Các khu vực">
            {accessibleNav.map(({ label, children: links }) => (
              <section className="mobile-more-group" key={label}>
                <h2>{label}</h2>
                {links.map(({ href, label: linkLabel }) => (
                  <Link
                    key={href}
                    aria-current={
                      desktopPathname === href ||
                      desktopPathname.startsWith(`${href}/`)
                        ? "page"
                        : undefined
                    }
                    href={isMobileRoute ? toMobileRoute(href)! : href}
                    onClick={() => setMobileMenuOpen(false)}
                  >
                    <span>{linkLabel}</span>
                    <span className="mobile-more-chevron" aria-hidden="true">
                      ›
                    </span>
                  </Link>
                ))}
              </section>
            ))}
            <section className="mobile-more-group mobile-more-account">
              <h2>Tài khoản</h2>
              <Link
                href={isMobileRoute ? toMobileRoute("/account")! : "/account"}
                aria-current={
                  desktopPathname === "/account" ? "page" : undefined
                }
                onClick={() => setMobileMenuOpen(false)}
              >
                <span>Tài khoản cá nhân</span>
                <span className="mobile-more-chevron" aria-hidden="true">
                  ›
                </span>
              </Link>
              <button
                type="button"
                onClick={async () => {
                  setMobileMenuOpen(false);
                  await supabase.auth.signOut();
                  router.replace("/login");
                }}
              >
                <span>Đăng xuất</span>
                <LogOut size={17} aria-hidden="true" />
              </button>
            </section>
          </nav>
        </div>
        <nav
          className="mobile-bottom-nav"
          aria-label="Điều hướng chính"
          inert={mobileMenuOpen}
        >
          {mobileNavItems.map(({ href, label, icon: Icon }) => {
            const active =
              desktopPathname === href ||
              desktopPathname.startsWith(`${href}/`);
            return (
              <Link
                key={href}
                href={isMobileRoute ? toMobileRoute(href)! : href}
                className={`mobile-bottom-link${active ? " active" : ""}`}
                aria-current={active ? "page" : undefined}
                onClick={() => setMobileMenuOpen(false)}
              >
                <Icon size={20} strokeWidth={2} aria-hidden="true" />
                <span>{label}</span>
              </Link>
            );
          })}
          <button
            type="button"
            ref={mobileMoreButtonRef}
            className={`mobile-bottom-link${mobileMenuOpen || !currentPageIsInMobileNav ? " active" : ""}`}
            aria-expanded={mobileMenuOpen}
            aria-controls="mobile-more-menu"
            onClick={() => {
              mobileMenuRestoreRef.current = mobileMoreButtonRef.current;
              setOpenMenu(null);
              setMobileMenuOpen((current) => !current);
            }}
          >
            <MoreHorizontal size={20} strokeWidth={2} aria-hidden="true" />
            <span>Thêm</span>
          </button>
        </nav>
      </div>
    </div>
  );
}
