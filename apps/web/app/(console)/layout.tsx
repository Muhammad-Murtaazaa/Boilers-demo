"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Flame,
  LayoutDashboard,
  ClipboardCheck,
  Truck,
  Warehouse,
  Gauge,
  BookOpen,
  Receipt,
  BarChart3,
  Factory,
  Building2,
  Users,
  Wrench,
  Settings,
  Smartphone,
  Bell,
  RefreshCw,
  ChevronDown,
  ShieldCheck,
  Check,
  Menu,
  X,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  LifeBuoy,
  ListFilter,
  AlertTriangle,
  Lock,
} from "lucide-react";
import {
  DemoStore,
  type AppUser,
  type Role,
  getSyncStatus,
  subscribeSyncStatus,
  awaitSharedReset,
  type SyncStatus,
} from "../demo-store";
import GlobalSearch from "./_components/GlobalSearch";
import HelpModal from "./_components/HelpModal";
import Modal from "./_components/Modal";
import { ROLE_MODULES, canAccessPage } from "./_components/role-access";
import { useState, useRef, useEffect } from "react";

type NavItem = { href: string; label: string; icon: React.ElementType };
type NavGroup = { title: string; items: NavItem[] };

// Lean client-model sidebar (CLIENTMODEL-SPEC): Overview / Finance /
// Operations. Maintenance is Admin only and is filtered out for every
// other role in both the grouped and the simple view.
const NAV_GROUPS: NavGroup[] = [
  {
    title: "Overview",
    items: [
      { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
      { href: "/approvals", label: "Approvals", icon: ClipboardCheck },
      { href: "/deliveries", label: "Fuel Deliveries", icon: Truck },
      { href: "/warehouse", label: "Warehouse", icon: Warehouse },
      { href: "/steam", label: "Steam Log", icon: Gauge },
    ],
  },
  {
    title: "Finance",
    items: [
      { href: "/ledgers", label: "Ledgers", icon: BookOpen },
      { href: "/expenses", label: "Expenses", icon: Receipt },
      { href: "/reports", label: "Reports", icon: BarChart3 },
    ],
  },
  {
    title: "Operations",
    items: [
      { href: "/boilers", label: "Boilers", icon: Factory },
      { href: "/sites", label: "Sites", icon: Building2 },
      { href: "/payroll", label: "Payroll", icon: Users },
      { href: "/maintenance", label: "Maintenance", icon: Wrench },
      { href: "/settings", label: "Settings", icon: Settings },
    ],
  },
];

const ALL_ITEMS: NavItem[] = NAV_GROUPS.flatMap((g) => g.items);

/** The role matrix lives in _components/role-access.ts (shared with
 *  GlobalSearch). It drives the nav, the direct-URL route guard in the
 *  main viewport below, and bell/reset visibility. Admin sees everything;
 *  every other role only its matrix — there is no "see everything" for
 *  non-admins. Foreman works in the field app, so the console shows him
 *  the Dashboard plus the Field App link only. */

// Simple/full preference is Admin-only and keyed per user id, so one
// user's choice can never leak into another user's session on the same
// device. ("simple" | "full" once that Admin toggles manually.)
const simplePrefKey = (userId: string) => `stoker-simple-view-pref:${userId}`;

const FOCUS_RING =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6600] focus-visible:ring-offset-1 focus-visible:ring-offset-[#181B20]";

function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? "")
    .join("");
}

export default function ConsoleLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const [resetting, setResetting] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [isUserMenuOpen, setIsUserMenuOpen] = useState(false);
  const [activeUser, setActiveUser] = useState<AppUser | null>(null);
  // False until the first store read lands. Until then the nav renders
  // empty and page content is withheld, so a non-admin never sees a flash
  // of the full nav or of a gated page on load / direct URL.
  const [userLoaded, setUserLoaded] = useState(false);
  const [allUsers, setAllUsers] = useState<AppUser[]>([]);
  const [siteNames, setSiteNames] = useState<Record<string, string>>({});
  const [companyName, setCompanyName] = useState("Stoker Boilers");
  // Default to the simple (role-matrix) view: full grouped nav is an
  // Admin-only opt-in applied after the user is known, never the
  // first-paint state.
  const [simpleView, setSimpleView] = useState(true);
  const [searchOpen, setSearchOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [resetConfirmOpen, setResetConfirmOpen] = useState(false);
  const [syncStatus, setSyncStatus] = useState<SyncStatus>("syncing");
  const [pendingCount, setPendingCount] = useState(0);
  const userMenuRef = useRef<HTMLDivElement>(null);
  const userMenuButtonRef = useRef<HTMLButtonElement>(null);
  const mobileMenuButtonRef = useRef<HTMLButtonElement>(null);
  const drawerRef = useRef<HTMLDivElement>(null);

  // Shared live-sync status pill (DemoStore sync engine)
  useEffect(() => {
    setSyncStatus(getSyncStatus());
    const unsub = subscribeSyncStatus(setSyncStatus);
    return () => unsub();
  }, []);

  const refreshUser = () => {
    setActiveUser(DemoStore.getActiveUser());
    setUserLoaded(true);
    setAllUsers(DemoStore.getUsers());
    const names: Record<string, string> = {};
    for (const s of DemoStore.getSites()) names[s.id] = s.name;
    setSiteNames(names);
    const settings = DemoStore.getSettings();
    if (settings?.companyName) setCompanyName(settings.companyName);
    // Pending fuel + steam + expense entries waiting for approval — the
    // badge on Approvals makes the queue impossible to miss.
    setPendingCount(DemoStore.pendingCount());
  };

  useEffect(() => {
    refreshUser();
    const unsub = DemoStore.subscribe(refreshUser);
    return () => unsub();
  }, []);

  useEffect(() => {
    setMobileOpen(false);
  }, [pathname]);

  const isForeman = activeUser?.role === "Foreman";
  const isAdmin = activeUser?.role === "Admin";

  // Simple view: "see everything" (full grouped nav) is Admin-only.
  // Non-admins always see exactly their role matrix — no toggle, and a
  // stored preference from another user on this device cannot widen it.
  // For an Admin, his own per-user manual toggle (persisted) wins;
  // otherwise he gets the full grouped view.
  useEffect(() => {
    if (!activeUser) return;
    if (activeUser.role !== "Admin") {
      setSimpleView(true);
      return;
    }
    let pref: string | null = null;
    try {
      pref = localStorage.getItem(simplePrefKey(activeUser.id));
    } catch {
      pref = null;
    }
    if (pref === "simple") setSimpleView(true);
    else if (pref === "full") setSimpleView(false);
    else setSimpleView(false);
  }, [activeUser?.id, activeUser?.role]);

  const toggleSimpleView = () => {
    // Admin only — the toggle is not rendered for other roles, and this
    // guard keeps it that way even if a stale handler fires.
    if (!activeUser || activeUser.role !== "Admin") return;
    const userId = activeUser.id;
    setSimpleView((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(simplePrefKey(userId), next ? "simple" : "full");
      } catch {
        // ignore
      }
      return next;
    });
  };

  // Global shortcuts: Ctrl/Cmd+K opens search; other pages can ask for Help.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setSearchOpen((o) => !o);
      }
    };
    const onOpenHelp = () => setHelpOpen(true);
    document.addEventListener("keydown", onKey);
    window.addEventListener("stoker:open-help", onOpenHelp);
    return () => {
      document.removeEventListener("keydown", onKey);
      window.removeEventListener("stoker:open-help", onOpenHelp);
    };
  }, []);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (userMenuRef.current && !userMenuRef.current.contains(event.target as Node)) {
        setIsUserMenuOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  // User menu: Escape closes and returns focus to the menu button.
  useEffect(() => {
    if (!isUserMenuOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        setIsUserMenuOpen(false);
        userMenuButtonRef.current?.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [isUserMenuOpen]);

  // Mobile drawer: initial focus on its Close button, Tab trapped
  // inside, Escape closes, focus restored to the opener on close.
  useEffect(() => {
    if (!mobileOpen) return;
    const opener = document.activeElement as HTMLElement | null;
    const drawer = drawerRef.current;
    drawer
      ?.querySelector<HTMLElement>(
        "button:not([disabled]), [href], [tabindex]:not([tabindex='-1'])"
      )
      ?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        setMobileOpen(false);
        return;
      }
      if (e.key !== "Tab" || !drawerRef.current) return;
      const focusables = Array.from(
        drawerRef.current.querySelectorAll<HTMLElement>(
          "button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex='-1'])"
        )
      ).filter((el) => el.offsetParent !== null);
      if (focusables.length === 0) {
        e.preventDefault();
        return;
      }
      const first = focusables[0] as HTMLElement;
      const last = focusables[focusables.length - 1] as HTMLElement;
      if (!drawerRef.current.contains(document.activeElement)) {
        e.preventDefault();
        (e.shiftKey ? last : first).focus();
      } else if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", onKey, true);
    return () => {
      document.removeEventListener("keydown", onKey, true);
      if (opener?.isConnected) opener.focus?.();
      else mobileMenuButtonRef.current?.focus();
    };
  }, [mobileOpen]);

  const isActive = (href: string) =>
    pathname === href || pathname.startsWith(href + "/");

  const currentItem = ALL_ITEMS.find((i) => isActive(i.href));
  const currentGroup = NAV_GROUPS.find((g) =>
    g.items.some((i) => i.href === currentItem?.href)
  );

  // Reset Demo wipes the shared data for everyone — Admin only. The
  // buttons are hidden for other roles; these guards are the second lock.
  const requestReset = () => {
    if (!isAdmin) return;
    setResetConfirmOpen(true);
  };

  const confirmReset = async () => {
    if (!isAdmin) return;
    setResetConfirmOpen(false);
    setResetting(true);
    DemoStore.resetDemo();
    // Wait for the shared reset to persist server-side before
    // reloading, instead of racing the reset POST (Stream E5).
    // Cap the wait so a hung network cannot trap the admin here;
    // the poll's per-collection push converges the server anyway.
    await Promise.race([
      awaitSharedReset(),
      new Promise((resolve) => setTimeout(resolve, 10000)),
    ]);
    setResetting(false);
    window.location.reload();
  };

  const handleSwitchUser = (userId: string) => {
    DemoStore.setActiveUser(userId);
    setIsUserMenuOpen(false);
  };

  const getRoleBadgeColor = (role?: Role) => {
    switch (role) {
      case "Admin":
        return "bg-purple-100 text-purple-700 border-purple-200";
      case "Accounts":
        return "bg-emerald-100 text-emerald-700 border-emerald-200";
      case "Plant Manager":
        return "bg-orange-100 text-[#FF6600] border-orange-200";
      case "Foreman":
        return "bg-blue-100 text-blue-700 border-blue-200";
      default:
        return "bg-gray-100 text-gray-700 border-gray-200";
    }
  };

  // Nav visibility = the role matrix, in both views. Maintenance and
  // Settings are Admin-only because no other role's matrix contains them.
  // No known user yet -> nothing renders (no full-nav flash on load).
  const canSeeItem = (item: NavItem): boolean =>
    canAccessPage(activeUser?.role, item.href);

  const renderNavLink = (item: NavItem, iconOnly: boolean, onNavigate?: () => void) => {
    const Icon = item.icon;
    const active = isActive(item.href);
    const showBadge = item.href === "/approvals" && pendingCount > 0;
    return (
      <li key={item.href}>
        <Link
          href={item.href}
          onClick={onNavigate}
          title={showBadge ? `${item.label} — ${pendingCount} waiting for approval` : item.label}
          aria-label={showBadge ? `${item.label}, ${pendingCount} waiting for approval` : item.label}
          aria-current={active ? "page" : undefined}
          className={`relative flex items-center gap-3 rounded-xl px-3 min-h-[44px] text-sm font-semibold transition-all duration-150 ${FOCUS_RING} ${
            iconOnly ? "justify-center px-0" : ""
          } ${
            active
              ? "bg-[#FF6600] text-white shadow-[0_6px_16px_rgba(255,102,0,0.35)]"
              : "text-gray-400 hover:bg-white/[0.06] hover:text-white"
          }`}
        >
          {active && !iconOnly && (
            <span className="absolute left-0 top-1/2 -translate-y-1/2 h-5 w-1 rounded-r bg-white/90" />
          )}
          <span className="relative shrink-0">
            <Icon className={`w-5 h-5 ${active ? "text-white" : "text-gray-500"}`} />
            {iconOnly && showBadge && (
              <span className="absolute -top-1.5 -right-2 min-w-[16px] h-4 px-1 rounded-full bg-amber-400 text-amber-950 text-[9px] font-black flex items-center justify-center">
                {pendingCount}
              </span>
            )}
          </span>
          {!iconOnly && <span className="truncate">{item.label}</span>}
          {!iconOnly && showBadge && (
            <span
              className={`ml-auto shrink-0 min-w-[22px] h-[22px] px-1.5 rounded-full text-[11px] font-black flex items-center justify-center ${
                active ? "bg-white text-[#FF6600]" : "bg-amber-400 text-amber-950"
              }`}
              title={`${pendingCount} entries waiting for approval`}
            >
              {pendingCount}
            </span>
          )}
        </Link>
      </li>
    );
  };

  const simpleItems: NavItem[] =
    simpleView && activeUser
      ? ROLE_MODULES[activeUser.role]
          .map((href) => ALL_ITEMS.find((i) => i.href === href))
          .filter((i): i is NavItem => Boolean(i))
          .filter(canSeeItem)
      : [];

  const renderNav = (iconOnly: boolean, onNavigate?: () => void) => (
    <nav className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden px-3 py-4 space-y-6" aria-label="Main menu">
      {simpleView ? (
        <div>
          {iconOnly ? (
            <div className="mx-2 mb-2 border-t border-white/10" aria-hidden="true" />
          ) : (
            <>
              <div className="px-3 mb-1 text-[10px] font-bold uppercase tracking-[0.14em] text-gray-500">
                My Pages
              </div>
              <p className="px-3 mb-2 text-[11px] leading-snug text-gray-500">
                {isForeman
                  ? "Foreman work happens in the Field App below."
                  : isAdmin
                    ? "Just the pages for your job. Turn off Simple view below to see everything."
                    : "Just the pages for your job."}
              </p>
            </>
          )}
          <ul className="space-y-1">
            {simpleItems.map((item) => renderNavLink(item, iconOnly, onNavigate))}
          </ul>
        </div>
      ) : (
        NAV_GROUPS.map((group) => {
          const items = group.items.filter(canSeeItem);
          if (items.length === 0) return null;
          return (
            <div key={group.title}>
              {iconOnly ? (
                <div className="mx-2 mb-2 border-t border-white/10" aria-hidden="true" />
              ) : (
                <div className="px-3 mb-2 text-[10px] font-bold uppercase tracking-[0.14em] text-gray-500">
                  {group.title}
                </div>
              )}
              <ul className="space-y-1">
                {items.map((item) => renderNavLink(item, iconOnly, onNavigate))}
              </ul>
            </div>
          );
        })
      )}

      {/* Simple view toggle — Admin only. Other roles always see exactly
          their role matrix; there is no "see everything" for them. */}
      {isAdmin && (
        <div className="pt-1">
          {iconOnly ? (
            <button
              onClick={toggleSimpleView}
              title={simpleView ? "Simple view is ON — tap to see all pages" : "Simple view is OFF — tap to show only your job's pages"}
              aria-label="Toggle simple view"
              aria-pressed={simpleView}
              className={`w-full flex items-center justify-center min-h-[44px] rounded-xl text-gray-400 hover:bg-white/[0.06] hover:text-white transition-colors ${FOCUS_RING} ${simpleView ? "bg-white/[0.06] text-[#FF6600]" : ""}`}
            >
              <ListFilter className="w-5 h-5 shrink-0" />
            </button>
          ) : (
            <button
              onClick={toggleSimpleView}
              aria-pressed={simpleView}
              className={`w-full flex items-center justify-between gap-3 rounded-xl px-3 min-h-[44px] text-left hover:bg-white/[0.06] transition-colors ${FOCUS_RING}`}
            >
              <span className="flex items-center gap-3 min-w-0">
                <ListFilter className={`w-5 h-5 shrink-0 ${simpleView ? "text-[#FF6600]" : "text-gray-500"}`} />
                <span className="min-w-0">
                  <span className="block text-sm font-semibold text-gray-200">Simple view</span>
                  <span className="block text-[11px] text-gray-500 truncate">
                    {simpleView ? "Showing only your job's pages" : "Showing all pages"}
                  </span>
                </span>
              </span>
              <span
                aria-hidden="true"
                className={`relative w-10 h-6 rounded-full shrink-0 transition-colors ${simpleView ? "bg-[#FF6600]" : "bg-white/15"}`}
              >
                <span
                  className={`absolute top-0.5 w-5 h-5 rounded-full bg-white shadow transition-all ${simpleView ? "left-[18px]" : "left-0.5"}`}
                />
              </span>
            </button>
          )}
        </div>
      )}
    </nav>
  );

  const renderBrand = (iconOnly: boolean) => (
    <Link href="/dashboard" className={`flex items-center gap-3 px-5 pt-5 pb-4 ${iconOnly ? "justify-center px-0" : ""}`}>
      <div className="w-10 h-10 rounded-2xl bg-[#FF6600] flex items-center justify-center text-white shadow-[0_4px_12px_rgba(255,102,0,0.4)] shrink-0">
        <Flame className="w-5 h-5 fill-white text-white" />
      </div>
      {!iconOnly && (
        <div className="flex flex-col min-w-0">
          <div className="font-extrabold text-lg tracking-tight font-[family-name:var(--font-display)] leading-none text-white truncate">
            Stoker <span className="text-[#FF6600]">Boilers</span>
          </div>
          <span className="text-[10px] text-gray-500 font-medium tracking-wide mt-1 truncate">
            {companyName === "Stoker Boilers" ? "Steam, Fuel & Ledgers" : companyName}
          </span>
        </div>
      )}
    </Link>
  );

  const renderSidebarFooter = (iconOnly: boolean) => (
    <div className="shrink-0 border-t border-white/10 p-3 space-y-1">
      <Link
        href="/f/home"
        title="Foreman Field App"
        aria-label="Foreman Field App"
        className={`flex items-center gap-3 rounded-xl px-3 min-h-[44px] text-sm font-semibold transition-colors ${FOCUS_RING} ${iconOnly ? "justify-center px-0" : ""} ${
          isForeman
            ? "bg-[#FF6600] text-white shadow-[0_6px_16px_rgba(255,102,0,0.35)]"
            : "text-gray-400 hover:bg-white/[0.06] hover:text-white"
        }`}
      >
        <Smartphone className={`w-5 h-5 shrink-0 ${isForeman ? "text-white" : "text-[#FF6600]"}`} />
        {!iconOnly && <span>Field App{isForeman ? " — my work" : ""}</span>}
      </Link>
      <button
        onClick={() => setHelpOpen(true)}
        title="Help / Getting Started"
        aria-label="Help and getting started"
        className={`w-full flex items-center gap-3 rounded-xl px-3 min-h-[44px] text-sm font-semibold text-gray-400 hover:bg-white/[0.06] hover:text-white transition-colors ${FOCUS_RING} ${iconOnly ? "justify-center px-0" : ""}`}
      >
        <LifeBuoy className="w-5 h-5 shrink-0 text-[#FF6600]" />
        {!iconOnly && <span>Help / Getting Started</span>}
      </button>
      {isAdmin && (
        <button
          onClick={requestReset}
          title="Reset All Demo Data (Admin only)"
          aria-label="Reset demo data"
          className={`w-full flex items-center gap-3 rounded-xl px-3 min-h-[44px] text-sm font-semibold text-gray-400 hover:bg-white/[0.06] hover:text-white transition-colors ${FOCUS_RING} ${iconOnly ? "justify-center px-0" : ""}`}
        >
          <RefreshCw className={`w-5 h-5 shrink-0 text-[#FF6600] ${resetting ? "animate-spin" : ""}`} />
          {!iconOnly && <span>Reset Demo</span>}
        </button>
      )}
      {!iconOnly && activeUser && (
        <div className="flex items-center gap-2.5 px-3 pt-3 pb-1 min-w-0">
          <span className="w-8 h-8 rounded-full bg-[#FF6600]/15 border border-[#FF6600]/40 text-[#FF6600] text-[11px] font-black flex items-center justify-center shrink-0">
            {initials(activeUser.name)}
          </span>
          <div className="min-w-0">
            <div className="text-xs font-bold text-white truncate">{activeUser.name}</div>
            <div className="text-[10px] text-gray-500 truncate">
              {activeUser.role}
              {activeUser.siteId && siteNames[activeUser.siteId]
                ? ` · ${siteNames[activeUser.siteId]}`
                : ""}
            </div>
          </div>
        </div>
      )}
    </div>
  );

  const sidebarInner = (iconOnly: boolean, onNavigate?: () => void) => (
    <div className="flex flex-col h-full bg-[#181B20]">
      {renderBrand(iconOnly)}
      <div className="mx-5 border-t border-white/10" />
      {renderNav(iconOnly, onNavigate)}
      {renderSidebarFooter(iconOnly)}
    </div>
  );

  // Route guard: the role matrix is enforced on direct URL access, not
  // just hidden in the nav. A known console page outside the active
  // role's matrix renders a clear "No access" panel INSTEAD of the page
  // (the page component never mounts, so none of its actions can run).
  // Unknown paths (no matching nav item) render as before.
  const routeAllowed =
    !currentItem || canAccessPage(activeUser?.role, currentItem.href);
  const myPages: NavItem[] = activeUser
    ? ROLE_MODULES[activeUser.role]
        .map((href) => ALL_ITEMS.find((i) => i.href === href))
        .filter((i): i is NavItem => Boolean(i))
    : [];

  return (
    <div className="app-shell relative h-screen bg-[#F3F4F7] text-[#111827] flex antialiased overflow-hidden">
      {/* Skip link: first tab stop, visible only on focus, jumps past
          the ~25-stop sidebar/header shell to the page content. */}
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:absolute focus:top-3 focus:left-3 focus:z-[80] focus:rounded-full focus:bg-[#FF6600] focus:px-4 focus:py-2.5 focus:text-sm focus:font-bold focus:text-white focus:shadow-lg focus:outline-none focus:ring-2 focus:ring-[#FF6600] focus:ring-offset-2"
      >
        Skip to main content
      </a>
      {/* Desktop sidebar */}
      <aside
        className={`hidden md:flex flex-col shrink-0 transition-[width] duration-200 ${collapsed ? "w-[76px]" : "w-[264px]"}`}
      >
        {sidebarInner(collapsed)}
      </aside>

      {/* Mobile slide-over sidebar */}
      {mobileOpen && (
        <div
          ref={drawerRef}
          id="mobile-nav-drawer"
          role="dialog"
          aria-modal="true"
          aria-label="Main menu"
          className="fixed inset-0 z-50 md:hidden"
        >
          {/* Backdrop is mouse-only: not a tab stop (Escape / X close). */}
          <div
            aria-hidden="true"
            onClick={() => setMobileOpen(false)}
            className="absolute inset-0 bg-black/50 backdrop-blur-[2px]"
          />
          <aside className="absolute left-0 top-0 bottom-0 w-[280px] max-w-[85vw] shadow-2xl flex flex-col">
            <button
              aria-label="Close menu"
              onClick={() => setMobileOpen(false)}
              className={`absolute top-4 right-3 z-10 w-11 h-11 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-white ${FOCUS_RING}`}
            >
              <X className="w-4 h-4" />
            </button>
            {sidebarInner(false, () => setMobileOpen(false))}
          </aside>
        </div>
      )}

      {/* Main column */}
      <div className="flex-1 flex flex-col min-w-0 h-full">
        {/* Top bar */}
        <header className="sticky top-0 z-40 bg-white/95 backdrop-blur border-b border-gray-200/90 px-3 sm:px-5 py-2.5 flex items-center gap-2 sm:gap-3 shrink-0">
          <button
            ref={mobileMenuButtonRef}
            onClick={() => setMobileOpen(true)}
            aria-label="Open menu"
            aria-expanded={mobileOpen}
            aria-controls="mobile-nav-drawer"
            aria-haspopup="dialog"
            className="md:hidden w-11 h-11 rounded-xl bg-gray-100 hover:bg-gray-200 flex items-center justify-center text-gray-700 shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6600]"
          >
            <Menu className="w-5 h-5" />
          </button>
          <button
            onClick={() => setCollapsed(!collapsed)}
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            className="hidden md:flex w-11 h-11 rounded-xl bg-gray-100 hover:bg-gray-200 items-center justify-center text-gray-700 shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6600]"
          >
            {collapsed ? <PanelLeftOpen className="w-[18px] h-[18px]" /> : <PanelLeftClose className="w-[18px] h-[18px]" />}
          </button>

          <div className="min-w-0">
            <nav aria-label="Breadcrumb" className="text-[11px] font-semibold text-gray-500 truncate">
              {currentGroup ? (
                <>
                  <span>{currentGroup.title}</span>
                  <span className="mx-1 text-gray-300">/</span>
                  <span className="text-gray-600">{currentItem?.label}</span>
                </>
              ) : (
                <span>Stoker Boilers</span>
              )}
            </nav>
            <h1 className="text-base sm:text-lg font-extrabold tracking-tight font-[family-name:var(--font-display)] truncate leading-tight">
              {currentItem?.label || "Stoker Boilers"}
            </h1>
          </div>

          {/* Global search */}
          <button
            onClick={() => setSearchOpen(true)}
            aria-label="Search anything"
            className="flex items-center gap-2 ml-auto min-h-[44px] rounded-full border border-gray-200 bg-gray-50 hover:bg-gray-100 text-gray-500 px-3 sm:px-4 transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6600]"
          >
            <Search className="w-4 h-4 shrink-0" />
            <span className="hidden lg:inline text-sm">Search anything…</span>
            <kbd className="hidden lg:inline text-[10px] font-bold text-gray-500 border border-gray-300 rounded-md px-1.5 py-0.5 bg-white">
              Ctrl/⌘K
            </kbd>
          </button>

          {/* Shared sync status — everyone sees the same live data */}
          <span
            role="status"
            title={
              syncStatus === "live"
                ? "Live — shared with everyone"
                : syncStatus === "syncing"
                  ? "Syncing…"
                  : syncStatus === "pending"
                    ? "Waiting — changes not yet sent"
                    : syncStatus === "storage-full"
                      ? "Storage full — free space so entries can save and sync"
                      : "Offline — will sync when back"
            }
            aria-label={
              syncStatus === "live"
                ? "Live, shared with everyone"
                : syncStatus === "syncing"
                  ? "Syncing"
                  : syncStatus === "pending"
                    ? "Waiting, changes not yet sent"
                    : syncStatus === "storage-full"
                      ? "Storage full, free space so entries can save and sync"
                      : "Offline, will sync when back"
            }
            className={`flex items-center gap-1.5 min-h-[44px] px-3 rounded-full border text-xs font-bold shrink-0 ${
              syncStatus === "live"
                ? "bg-emerald-50 border-emerald-200 text-emerald-700"
                : syncStatus === "syncing" || syncStatus === "pending"
                  ? "bg-amber-50 border-amber-200 text-amber-700"
                  : "bg-red-50 border-red-200 text-red-600"
            }`}
          >
            <span
              className={`w-2 h-2 rounded-full shrink-0 ${
                syncStatus === "live"
                  ? "bg-emerald-500"
                  : syncStatus === "syncing" || syncStatus === "pending"
                    ? "bg-amber-500 animate-pulse"
                    : "bg-red-500"
              }`}
            />
            {/* Text from sm up (short form until xl) — never dot-only
                above phone width; below sm the aria-label carries it. */}
            <span className="hidden sm:inline xl:hidden" aria-hidden="true">
              {syncStatus === "live"
                ? "Live"
                : syncStatus === "syncing"
                  ? "Syncing…"
                  : syncStatus === "pending"
                    ? "Waiting"
                    : syncStatus === "storage-full"
                      ? "Storage full"
                      : "Offline"}
            </span>
            <span className="hidden xl:inline" aria-hidden="true">
              {syncStatus === "live"
                ? "Live — shared with everyone"
                : syncStatus === "syncing"
                  ? "Syncing…"
                  : syncStatus === "pending"
                    ? "Waiting — changes not yet sent"
                    : syncStatus === "storage-full"
                      ? "Storage full"
                      : "Offline — will sync when back"}
            </span>
          </span>

          {/* Help */}
          <button
            onClick={() => setHelpOpen(true)}
            aria-label="Help and getting started"
            className="flex items-center gap-1.5 min-h-[44px] px-3 rounded-full bg-orange-50 hover:bg-orange-100 border border-orange-200 text-[#FF6600] text-sm font-bold transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6600]"
          >
            <LifeBuoy className="w-4 h-4" />
            <span className="hidden sm:inline">Help</span>
          </button>

          <Link
            href="/f/home"
            className={
              isForeman
                ? // The foreman's real workplace — always visible, filled.
                  "flex items-center gap-1.5 px-3.5 min-h-[44px] text-xs font-extrabold text-white bg-[#FF6600] hover:bg-orange-600 rounded-full shadow-[0_4px_12px_rgba(255,102,0,0.35)] transition-colors shrink-0"
                : "hidden sm:flex items-center gap-1.5 px-3 min-h-[44px] text-xs font-bold text-[#FF6600] bg-orange-50 hover:bg-orange-100 rounded-full border border-orange-200 transition-colors shrink-0"
            }
          >
            <Smartphone className="w-3.5 h-3.5" />
            <span>{isForeman ? "Open Field App" : "Field App"}</span>
          </Link>

          {isAdmin && (
            <button
              onClick={requestReset}
              title="Reset All Demo Data (Admin only)"
              aria-label="Reset demo data"
              className="hidden sm:flex items-center gap-1.5 px-3 min-h-[44px] text-xs font-semibold text-gray-700 bg-gray-100 hover:bg-gray-200 rounded-full border border-gray-200 transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6600]"
            >
              <RefreshCw className={`w-3 h-3 text-[#FF6600] ${resetting ? "animate-spin" : ""}`} />
              <span>Reset Demo</span>
            </button>
          )}

          {/* Approvals bell — only roles whose matrix includes Approvals
              (Admin, Accounts). Foreman/Plant Manager never see it. */}
          {canAccessPage(activeUser?.role, "/approvals") && (
          <Link
            href="/approvals"
            aria-label={
              pendingCount > 0
                ? `Approvals — ${pendingCount} entries waiting`
                : "Approvals — nothing waiting"
            }
            title={
              pendingCount > 0
                ? `${pendingCount} entries waiting for approval`
                : "Nothing waiting for approval"
            }
            className="relative hidden md:flex w-11 h-11 rounded-full bg-gray-100 hover:bg-gray-200 items-center justify-center text-gray-600 transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6600]"
          >
            <Bell className="w-4 h-4" />
            {pendingCount > 0 && (
              <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-[#FF6600] text-white text-[10px] font-black flex items-center justify-center ring-2 ring-white">
                {pendingCount}
              </span>
            )}
          </Link>
          )}

          {/* User Profile & Account Switcher Dropdown */}
          <div
            className="relative shrink-0"
            ref={userMenuRef}
            onBlur={(e) => {
              // Close when focus leaves the menu entirely (Tab away).
              if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
                setIsUserMenuOpen(false);
              }
            }}
          >
            <button
              ref={userMenuButtonRef}
              onClick={() => setIsUserMenuOpen(!isUserMenuOpen)}
              aria-label="Switch active user"
              aria-haspopup="true"
              aria-expanded={isUserMenuOpen}
              aria-controls="user-switcher-menu"
              className="flex items-center gap-2 pl-1.5 pr-2 min-h-[44px] rounded-full hover:bg-gray-100 border border-transparent hover:border-gray-200 transition-all text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6600]"
            >
              <span className="w-8 h-8 rounded-full bg-orange-50 border border-orange-200 text-[#FF6600] text-[11px] font-black flex items-center justify-center shrink-0">
                {activeUser ? initials(activeUser.name) : "?"}
              </span>
              <div className="hidden lg:flex flex-col text-left max-w-[140px]">
                <span className="text-xs font-bold text-gray-900 leading-none truncate">
                  {activeUser?.name || "User"}
                </span>
                <span className="text-[10px] text-gray-500 font-medium mt-0.5 truncate">
                  {activeUser?.role || "Staff"}
                  {activeUser?.siteId && siteNames[activeUser.siteId]
                    ? ` · ${siteNames[activeUser.siteId]}`
                    : ""}
                </span>
              </div>
              <ChevronDown className={`w-3.5 h-3.5 text-gray-500 transition-transform ${isUserMenuOpen ? "rotate-180" : ""}`} />
            </button>

            {isUserMenuOpen && (
              <div id="user-switcher-menu" className="absolute top-full right-0 mt-2 w-80 max-w-[calc(100vw-2rem)] bg-white rounded-2xl shadow-2xl border border-gray-200 p-3 z-50">
                <div className="flex items-center justify-between pb-2 border-b border-gray-100 mb-2">
                  <div className="flex flex-col">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-gray-500">
                      Switch Active Role / User
                    </span>
                    <span className="text-[11px] text-gray-500">
                      See the software as that person sees it
                    </span>
                  </div>
                  {isAdmin && (
                    <Link
                      href="/settings"
                      onClick={() => setIsUserMenuOpen(false)}
                      className="w-11 h-11 flex items-center justify-center hover:bg-gray-100 rounded-lg text-gray-500 hover:text-[#FF6600]"
                      title="Manage users in Settings"
                      aria-label="Manage users in Settings"
                    >
                      <Settings className="w-4 h-4" />
                    </Link>
                  )}
                </div>

                <div className="space-y-1.5 max-h-80 overflow-y-auto">
                  {allUsers.map((u) => {
                    const isSelected = activeUser?.id === u.id;
                    return (
                      <button
                        key={u.id}
                        onClick={() => handleSwitchUser(u.id)}
                        aria-current={isSelected ? "true" : undefined}
                        aria-label={
                          isSelected
                            ? `${u.name}, ${u.role} (current user)`
                            : `${u.name}, ${u.role}`
                        }
                        className={`w-full flex items-center justify-between gap-2 p-2 min-h-[44px] rounded-xl text-left transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6600] ${
                          isSelected
                            ? "bg-orange-50/80 border border-orange-200"
                            : "hover:bg-gray-50 border border-transparent"
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span className="w-8 h-8 rounded-full bg-orange-50 border border-orange-200 text-[#FF6600] text-[10px] font-black flex items-center justify-center shrink-0">
                            {initials(u.name)}
                          </span>
                          <div className="min-w-0">
                            <div className="text-xs font-bold text-gray-900 truncate flex items-center gap-1.5">
                              <span>{u.name}</span>
                              {isSelected && <Check className="w-3.5 h-3.5 text-[#FF6600]" />}
                            </div>
                            <div className="text-[10px] text-gray-500 truncate">
                              {u.siteId && siteNames[u.siteId]
                                ? siteNames[u.siteId]
                                : u.phone || "Office"}
                            </div>
                          </div>
                        </div>
                        <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border shrink-0 ${getRoleBadgeColor(u.role)}`}>
                          {u.role}
                        </span>
                      </button>
                    );
                  })}
                </div>

                <div className="pt-2.5 mt-2 border-t border-gray-100 flex items-center justify-between text-[11px]">
                  <span className="text-gray-500 flex items-center gap-1">
                    <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                    Each role sees its own pages
                  </span>
                  {isAdmin && (
                    <Link
                      href="/settings"
                      onClick={() => setIsUserMenuOpen(false)}
                      className="font-bold text-[#FF6600] hover:underline"
                    >
                      Users &rarr;
                    </Link>
                  )}
                </div>
              </div>
            )}
          </div>
        </header>

        {/* Main App Content Viewport */}
        <main
          id="main-content"
          tabIndex={-1}
          className="flex-1 overflow-y-auto overflow-x-hidden min-w-0 outline-none"
        >
          <div className="max-w-[1400px] w-full mx-auto p-4 sm:p-6 lg:p-8">
            {!userLoaded ? (
              // Withhold page content until the active user (and so the
              // role) is known — a gated page must never flash or mount
              // for the wrong role on load / direct URL.
              <div
                role="status"
                aria-label="Loading"
                className="bg-white border border-gray-200 rounded-3xl px-6 py-16 text-center"
              >
                <span className="mx-auto block w-10 h-10 rounded-full border-[3px] border-orange-100 border-t-[#FF6600] animate-spin" />
                <p className="text-sm font-semibold text-gray-500 mt-4">Loading…</p>
              </div>
            ) : currentItem && !routeAllowed ? (
              <div className="bg-white border border-gray-200 rounded-3xl px-6 py-12 text-center space-y-4">
                <div className="mx-auto w-14 h-14 rounded-2xl bg-orange-50 border border-orange-200 text-[#FF6600] flex items-center justify-center">
                  <Lock className="w-7 h-7" />
                </div>
                <h2 className="text-lg font-extrabold text-gray-900">
                  No access for your role
                </h2>
                <p className="text-sm text-gray-500 max-w-md mx-auto leading-relaxed">
                  <strong className="text-gray-700">{currentItem.label}</strong>{" "}
                  is not part of the{" "}
                  {activeUser ? (
                    <>
                      <strong className="text-gray-700">{activeUser.role}</strong>{" "}
                      role. You are signed in as {activeUser.name} (
                      {activeUser.role}).
                    </>
                  ) : (
                    <>current role. No active user is selected.</>
                  )}{" "}
                  If you need this page, please ask the Admin.
                </p>
                {isForeman ? (
                  <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-1">
                    <Link
                      href="/f/home"
                      className="inline-flex items-center gap-2 min-h-[48px] px-6 rounded-full bg-[#FF6600] hover:bg-orange-600 text-white text-sm font-extrabold shadow-[0_4px_14px_rgba(255,102,0,0.35)] transition-colors"
                    >
                      <Smartphone className="w-4 h-4" />
                      Open Field App — my work
                    </Link>
                    <Link
                      href="/dashboard"
                      className="inline-flex items-center gap-2 min-h-[48px] px-6 rounded-full bg-gray-100 hover:bg-gray-200 text-gray-700 text-sm font-bold transition-colors"
                    >
                      <LayoutDashboard className="w-4 h-4" />
                      Go to Dashboard
                    </Link>
                  </div>
                ) : (
                  myPages.length > 0 && (
                    <div className="pt-1">
                      <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-gray-500 mb-2.5">
                        Your pages
                      </p>
                      <div className="flex flex-wrap items-center justify-center gap-2">
                        {myPages.map((item) => {
                          const Icon = item.icon;
                          return (
                            <Link
                              key={item.href}
                              href={item.href}
                              className="inline-flex items-center gap-1.5 min-h-[44px] px-4 rounded-full bg-gray-100 hover:bg-orange-50 hover:text-[#FF6600] border border-gray-200 hover:border-orange-200 text-gray-700 text-sm font-bold transition-colors"
                            >
                              <Icon className="w-4 h-4" />
                              {item.label}
                            </Link>
                          );
                        })}
                      </div>
                    </div>
                  )
                )}
              </div>
            ) : (
              <>
                {isForeman && pathname === "/dashboard" && (
                  <Link
                    href="/f/home"
                    className="mb-5 flex items-center gap-4 rounded-3xl bg-[#181B20] px-5 py-4 sm:px-6 text-white shadow-lg hover:bg-[#20242b] transition-colors"
                  >
                    <span className="w-12 h-12 rounded-2xl bg-[#FF6600] flex items-center justify-center shrink-0 shadow-[0_4px_12px_rgba(255,102,0,0.4)]">
                      <Smartphone className="w-6 h-6" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-base sm:text-lg font-extrabold tracking-tight">
                        Your work is in the Field App
                      </span>
                      <span className="block text-sm text-gray-500">
                        Fuel loads, steam, expenses, warehouse and staff salary —
                        tap to open it.
                      </span>
                    </span>
                    <span className="shrink-0 rounded-full bg-[#FF6600] px-4 py-2 text-sm font-extrabold">
                      Open
                    </span>
                  </Link>
                )}
                {children}
              </>
            )}
          </div>
        </main>
      </div>

      {/* Global search (Ctrl+K) */}
      <GlobalSearch open={searchOpen} onClose={() => setSearchOpen(false)} />

      {/* Help / Getting Started */}
      <HelpModal open={helpOpen} onClose={() => setHelpOpen(false)} />

      {/* Reset confirmation — many hands use this demo, no instant wipes.
          Admin only, like the buttons that open it. */}
      {isAdmin && resetConfirmOpen && (
        // Shared Modal: Escape + Tab trap + focus restore; initial focus
        // lands on Cancel (first focusable, no field) — the safe choice
        // for a destructive confirm. Backdrop is not a tab stop.
        <Modal
          label="Confirm reset"
          labelledBy="reset-dialog-title"
          describedBy="reset-dialog-desc"
          onClose={() => setResetConfirmOpen(false)}
          backdropClassName="fixed inset-0 z-[70] flex items-center justify-center px-4 bg-black/50 backdrop-blur-[2px]"
          panelClassName="relative w-full max-w-sm bg-white rounded-3xl shadow-2xl border border-gray-200 p-6 outline-none"
        >
            <span className="w-12 h-12 rounded-2xl bg-red-50 border border-red-100 flex items-center justify-center text-red-500 mb-4">
              <AlertTriangle className="w-6 h-6" />
            </span>
            <h2 id="reset-dialog-title" className="text-lg font-extrabold tracking-tight font-[family-name:var(--font-display)] text-gray-900">
              Reset all demo data?
            </h2>
            <p id="reset-dialog-desc" className="text-sm text-gray-500 mt-2 leading-relaxed">
              This resets the shared demo data for EVERYONE using this software —
              fuel entries, steam, expenses, ledgers and everything else goes
              back to how it started, on every device.
            </p>
            <div className="flex gap-2 mt-6">
              <button
                onClick={() => setResetConfirmOpen(false)}
                className="flex-1 min-h-[44px] px-4 rounded-full bg-gray-100 hover:bg-gray-200 text-gray-700 text-sm font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6600]"
              >
                Cancel
              </button>
              <button
                onClick={confirmReset}
                className="flex-1 min-h-[44px] px-4 rounded-full bg-red-500 hover:bg-red-600 text-white text-sm font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500 focus-visible:ring-offset-2"
              >
                Yes, reset everything
              </button>
            </div>
        </Modal>
      )}
    </div>
  );
}
