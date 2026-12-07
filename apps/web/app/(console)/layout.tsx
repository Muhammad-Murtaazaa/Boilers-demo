"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Flame,
  LayoutDashboard,
  Factory,
  Wrench,
  ShoppingBag,
  Boxes,
  FileText,
  Users,
  Building2,
  Receipt,
  Truck,
  DollarSign,
  Smartphone,
  Bell,
  RefreshCw,
  ChevronDown,
  BookOpen,
  Gauge,
  BarChart3,
  Settings,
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
} from "lucide-react";
import {
  DemoStore,
  DemoUserAccount,
  DemoRolePermissions,
  getSyncStatus,
  subscribeSyncStatus,
  SyncStatus,
} from "../demo-store";
import GlobalSearch from "./_components/GlobalSearch";
import HelpModal from "./_components/HelpModal";
import { useState, useRef, useEffect } from "react";

type NavItem = { href: string; label: string; icon: React.ElementType };
type NavGroup = { title: string; items: NavItem[] };

const NAV_GROUPS: NavGroup[] = [
  {
    title: "Operations",
    items: [
      { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
      { href: "/boilers", label: "Boilers Fleet", icon: Factory },
      { href: "/steam", label: "Steam Records", icon: Gauge },
      { href: "/sites", label: "Client Sites", icon: Building2 },
    ],
  },
  {
    title: "Supply Chain",
    items: [
      { href: "/procurement", label: "Procurement", icon: ShoppingBag },
      { href: "/inventory", label: "Inventory", icon: Boxes },
      { href: "/deliveries", label: "Fuel Deliveries", icon: Truck },
      { href: "/maintenance", label: "Maintenance", icon: Wrench },
    ],
  },
  {
    title: "Finance",
    items: [
      { href: "/reports", label: "Reports", icon: BarChart3 },
      { href: "/invoicing", label: "Invoicing", icon: FileText },
      { href: "/expenses", label: "Expenses & Vouchers", icon: Receipt },
      { href: "/cash", label: "Petty Cash", icon: DollarSign },
      { href: "/ledgers", label: "Financial Ledgers", icon: BookOpen },
    ],
  },
  {
    title: "People & Quality",
    items: [
      { href: "/hr", label: "Staff & HR", icon: Users },
      { href: "/settings", label: "System Settings", icon: Settings },
    ],
  },
];

const ALL_ITEMS: NavItem[] = NAV_GROUPS.flatMap((g) => g.items);

// Nav href -> Settings permission-matrix module. The matrix's "View" toggle
// for a module hides that module from the role's sidebar (both views).
// Super Admin always sees everything; roles with no matrix entry are
// never restricted.
const PERMISSION_MODULE_FOR_HREF: Record<string, "boilers" | "steam" | "inventory" | "procurement" | "expenses" | "settings"> = {
  "/boilers": "boilers",
  "/steam": "steam",
  "/inventory": "inventory",
  "/procurement": "procurement",
  "/expenses": "expenses",
  "/settings": "settings",
};

/** Simple view: only the pages each role actually needs, in plain order.
 *  Dashboard is always first. Only Super Admin is not listed here —
 *  admins default to the full grouped view. */
const ROLE_SIMPLE_MODULES: Record<string, string[]> = {
  "Site Supervisor": [
    "/dashboard",
    "/boilers",
    "/steam",
    "/sites",
    "/deliveries",
    "/expenses",
    "/cash",
    "/maintenance",
    "/reports",
  ],
  "Boiler Foreman": [
    "/dashboard",
    "/boilers",
    "/steam",
    "/maintenance",
    "/inventory",
  ],
  "Accounts & Finance": [
    "/dashboard",
    "/reports",
    "/invoicing",
    "/expenses",
    "/cash",
    "/ledgers",
    "/procurement",
  ],
  // Plant Managers run the whole plant: their simple list is every page,
  // in plain order — nothing is hidden from them.
  "Plant Manager": [
    "/dashboard",
    "/boilers",
    "/steam",
    "/sites",
    "/procurement",
    "/inventory",
    "/deliveries",
    "/maintenance",
    "/reports",
    "/invoicing",
    "/expenses",
    "/cash",
    "/ledgers",
    "/hr",
    "/settings",
  ],
};

const SIMPLE_DEFAULT_ROLES = Object.keys(ROLE_SIMPLE_MODULES);
const SIMPLE_PREF_KEY = "stoker-simple-view-pref"; // "simple" | "full" once the user toggles manually

const FOCUS_RING =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6600] focus-visible:ring-offset-1 focus-visible:ring-offset-[#181B20]";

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
  const [activeUser, setActiveUser] = useState<DemoUserAccount | null>(null);
  const [allUsers, setAllUsers] = useState<DemoUserAccount[]>([]);
  const [simpleView, setSimpleView] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [resetConfirmOpen, setResetConfirmOpen] = useState(false);
  const [syncStatus, setSyncStatus] = useState<SyncStatus>("syncing");
  const userMenuRef = useRef<HTMLDivElement>(null);

  // Shared live-sync status pill (DemoStore sync engine)
  useEffect(() => {
    setSyncStatus(getSyncStatus());
    const unsub = subscribeSyncStatus(setSyncStatus);
    return () => unsub();
  }, []);

  const [rolePermissions, setRolePermissions] = useState<Record<string, DemoRolePermissions>>({});

  const [pendingFuelCount, setPendingFuelCount] = useState(0);

  const refreshUser = () => {
    setActiveUser(DemoStore.getActiveUser());
    setAllUsers(DemoStore.getUserAccounts());
    setRolePermissions(DemoStore.getRolePermissions());
    // Field fuel entries waiting for office verification — the badge on
    // the Deliveries menu item makes the queue impossible to miss.
    setPendingFuelCount(DemoStore.getPendingFuelEntries().length);
  };

  const canSeeItem = (item: NavItem): boolean => {
    if (!activeUser || activeUser.role === "Super Admin") return true;
    const mod = PERMISSION_MODULE_FOR_HREF[item.href];
    if (!mod) return true;
    const rolePerms = rolePermissions[activeUser.role];
    if (!rolePerms) return true;
    return rolePerms[mod]?.view !== false;
  };

  useEffect(() => {
    refreshUser();
    const unsub = DemoStore.subscribe(refreshUser);
    return () => unsub();
  }, []);

  useEffect(() => {
    setMobileOpen(false);
  }, [pathname]);

  // Simple view: a manual toggle (persisted) wins; otherwise each role's
  // default applies whenever the active user changes.
  useEffect(() => {
    if (!activeUser) return;
    let pref: string | null = null;
    try {
      pref = localStorage.getItem(SIMPLE_PREF_KEY);
    } catch {
      pref = null;
    }
    if (pref === "simple") setSimpleView(true);
    else if (pref === "full") setSimpleView(false);
    else setSimpleView(SIMPLE_DEFAULT_ROLES.includes(activeUser.role));
  }, [activeUser?.id, activeUser?.role]);

  const toggleSimpleView = () => {
    setSimpleView((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(SIMPLE_PREF_KEY, next ? "simple" : "full");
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

  const isActive = (href: string) =>
    pathname === href || pathname.startsWith(href + "/");

  const currentItem = ALL_ITEMS.find((i) => isActive(i.href));
  const currentGroup = NAV_GROUPS.find((g) =>
    g.items.some((i) => i.href === currentItem?.href)
  );

  const requestReset = () => setResetConfirmOpen(true);

  const confirmReset = () => {
    setResetConfirmOpen(false);
    setResetting(true);
    DemoStore.resetStore();
    setTimeout(() => {
      setResetting(false);
      window.location.reload();
    }, 400);
  };

  const handleSwitchUser = (userId: string) => {
    DemoStore.setActiveUser(userId);
    setIsUserMenuOpen(false);
  };

  const getRoleBadgeColor = (role?: string) => {
    switch (role) {
      case "Super Admin":
        return "bg-purple-100 text-purple-700 border-purple-200";
      case "Site Supervisor":
        return "bg-amber-100 text-amber-700 border-amber-200";
      case "Boiler Foreman":
        return "bg-blue-100 text-blue-700 border-blue-200";
      case "Accounts & Finance":
        return "bg-emerald-100 text-emerald-700 border-emerald-200";
      case "Plant Manager":
        return "bg-orange-100 text-[#FF6600] border-orange-200";
      default:
        return "bg-gray-100 text-gray-700 border-gray-200";
    }
  };

  const renderNavLink = (item: NavItem, iconOnly: boolean, onNavigate?: () => void) => {
    const Icon = item.icon;
    const active = isActive(item.href);
    return (
      <li key={item.href}>
        <Link
          href={item.href}
          onClick={onNavigate}
          title={item.label}
          aria-label={item.label}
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
          <Icon className={`w-5 h-5 shrink-0 ${active ? "text-white" : "text-gray-500"}`} />
          {!iconOnly && <span className="truncate">{item.label}</span>}
          {item.href === "/deliveries" && pendingFuelCount > 0 && (
            <span
              className={`ml-auto shrink-0 min-w-[22px] h-[22px] px-1.5 rounded-full text-[11px] font-black flex items-center justify-center ${
                active ? "bg-white text-[#FF6600]" : "bg-amber-400 text-amber-950"
              }`}
              title={`${pendingFuelCount} fuel entries waiting for office verification`}
            >
              {pendingFuelCount}
            </span>
          )}
        </Link>
      </li>
    );
  };

  const simpleItems: NavItem[] =
    simpleView && activeUser
      ? (ROLE_SIMPLE_MODULES[activeUser.role] || ["/dashboard"])
          .map((href) => ALL_ITEMS.find((i) => i.href === href))
          .filter((i): i is NavItem => Boolean(i))
          .filter(canSeeItem)
      : [];

  const renderNav = (iconOnly: boolean, onNavigate?: () => void) => (
    <nav className="flex-1 overflow-y-auto overflow-x-hidden px-3 py-4 space-y-6" aria-label="Main menu">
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
                Just the pages for your job. Turn off Simple view below to see everything.
              </p>
            </>
          )}
          <ul className="space-y-1">
            {simpleItems.map((item) => renderNavLink(item, iconOnly, onNavigate))}
          </ul>
        </div>
      ) : (
        NAV_GROUPS.map((group) => (
          <div key={group.title}>
            {iconOnly ? (
              <div className="mx-2 mb-2 border-t border-white/10" aria-hidden="true" />
            ) : (
              <div className="px-3 mb-2 text-[10px] font-bold uppercase tracking-[0.14em] text-gray-500">
                {group.title}
              </div>
            )}
            <ul className="space-y-1">
              {group.items.filter(canSeeItem).map((item) => renderNavLink(item, iconOnly, onNavigate))}
            </ul>
          </div>
        ))
      )}

      {/* Simple view toggle */}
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
    </nav>
  );

  const renderBrand = (iconOnly: boolean) => (
    <Link href="/dashboard" className={`flex items-center gap-3 px-5 pt-5 pb-4 ${iconOnly ? "justify-center px-0" : ""}`}>
      <div className="w-10 h-10 rounded-2xl bg-[#FF6600] flex items-center justify-center text-white shadow-[0_4px_12px_rgba(255,102,0,0.4)] shrink-0">
        <Flame className="w-5 h-5 fill-white text-white" />
      </div>
      {!iconOnly && (
        <div className="flex flex-col min-w-0">
          <div className="font-extrabold text-lg tracking-tight font-[family-name:var(--font-display)] leading-none text-white">
            Stoker <span className="text-[#FF6600]">Boilers</span>
          </div>
          <span className="text-[10px] text-gray-500 font-medium tracking-wide mt-1">
            Enterprise Steam Operations
          </span>
        </div>
      )}
    </Link>
  );

  const renderSidebarFooter = (iconOnly: boolean) => (
    <div className="border-t border-white/10 p-3 space-y-1">
      <Link
        href="/simulator"
        title="Field App Simulator"
        aria-label="Field App Simulator"
        className={`flex items-center gap-3 rounded-xl px-3 min-h-[44px] text-sm font-semibold text-gray-400 hover:bg-white/[0.06] hover:text-white transition-colors ${FOCUS_RING} ${iconOnly ? "justify-center px-0" : ""}`}
      >
        <Smartphone className="w-5 h-5 shrink-0 text-[#FF6600]" />
        {!iconOnly && <span>Field App</span>}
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
      <button
        onClick={requestReset}
        title="Reset All Demo Data"
        aria-label="Reset demo data"
        className={`w-full flex items-center gap-3 rounded-xl px-3 min-h-[44px] text-sm font-semibold text-gray-400 hover:bg-white/[0.06] hover:text-white transition-colors ${FOCUS_RING} ${iconOnly ? "justify-center px-0" : ""}`}
      >
        <RefreshCw className={`w-5 h-5 shrink-0 text-[#FF6600] ${resetting ? "animate-spin" : ""}`} />
        {!iconOnly && <span>Reset Demo</span>}
      </button>
      {!iconOnly && activeUser && (
        <div className="flex items-center gap-2.5 px-3 pt-3 pb-1 min-w-0">
          <img
            src={activeUser.avatar}
            alt={activeUser.name}
            className="w-8 h-8 rounded-full object-cover ring-2 ring-[#FF6600]/40 shrink-0"
          />
          <div className="min-w-0">
            <div className="text-xs font-bold text-white truncate">{activeUser.name}</div>
            <div className="text-[10px] text-gray-500 truncate">{activeUser.role}</div>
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

  return (
    <div className="app-shell h-screen bg-[#F3F4F7] text-[#111827] flex antialiased overflow-hidden">
      {/* Desktop sidebar */}
      <aside
        className={`hidden md:flex flex-col shrink-0 transition-[width] duration-200 ${collapsed ? "w-[76px]" : "w-[264px]"}`}
      >
        {sidebarInner(collapsed)}
      </aside>

      {/* Mobile slide-over sidebar */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 md:hidden">
          <button
            aria-label="Close menu"
            onClick={() => setMobileOpen(false)}
            className="absolute inset-0 bg-black/50 backdrop-blur-[2px]"
          />
          <aside className="absolute left-0 top-0 bottom-0 w-[280px] max-w-[85vw] shadow-2xl flex flex-col">
            <button
              aria-label="Close menu"
              onClick={() => setMobileOpen(false)}
              className="absolute top-4 right-3 z-10 w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-white"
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
            onClick={() => setMobileOpen(true)}
            aria-label="Open menu"
            className="md:hidden w-11 h-11 rounded-xl bg-gray-100 hover:bg-gray-200 flex items-center justify-center text-gray-700 shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6600]"
          >
            <Menu className="w-5 h-5" />
          </button>
          <button
            onClick={() => setCollapsed(!collapsed)}
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            className="hidden md:flex w-9 h-9 rounded-xl bg-gray-100 hover:bg-gray-200 items-center justify-center text-gray-700 shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6600]"
          >
            {collapsed ? <PanelLeftOpen className="w-[18px] h-[18px]" /> : <PanelLeftClose className="w-[18px] h-[18px]" />}
          </button>

          <div className="min-w-0">
            <nav aria-label="Breadcrumb" className="text-[11px] font-semibold text-gray-400 truncate">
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
            className="flex items-center gap-2 ml-auto min-h-[40px] rounded-full border border-gray-200 bg-gray-50 hover:bg-gray-100 text-gray-500 px-3 sm:px-4 transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6600]"
          >
            <Search className="w-4 h-4 shrink-0" />
            <span className="hidden lg:inline text-sm">Search anything…</span>
            <kbd className="hidden lg:inline text-[10px] font-bold text-gray-400 border border-gray-300 rounded-md px-1.5 py-0.5 bg-white">
              Ctrl+K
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
                  : "Offline — will sync when back"
            }
            aria-label={
              syncStatus === "live"
                ? "Live, shared with everyone"
                : syncStatus === "syncing"
                  ? "Syncing"
                  : "Offline, will sync when back"
            }
            className={`flex items-center gap-1.5 min-h-[40px] px-3 rounded-full border text-xs font-bold shrink-0 ${
              syncStatus === "live"
                ? "bg-emerald-50 border-emerald-200 text-emerald-700"
                : syncStatus === "syncing"
                  ? "bg-amber-50 border-amber-200 text-amber-700"
                  : "bg-red-50 border-red-200 text-red-600"
            }`}
          >
            <span
              className={`w-2 h-2 rounded-full shrink-0 ${
                syncStatus === "live"
                  ? "bg-emerald-500"
                  : syncStatus === "syncing"
                    ? "bg-amber-500 animate-pulse"
                    : "bg-red-500"
              }`}
            />
            <span className="hidden xl:inline">
              {syncStatus === "live"
                ? "Live — shared with everyone"
                : syncStatus === "syncing"
                  ? "Syncing…"
                  : "Offline — will sync when back"}
            </span>
          </span>

          {/* Help */}
          <button
            onClick={() => setHelpOpen(true)}
            aria-label="Help and getting started"
            className="flex items-center gap-1.5 min-h-[40px] px-3 rounded-full bg-orange-50 hover:bg-orange-100 border border-orange-200 text-[#FF6600] text-sm font-bold transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6600]"
          >
            <LifeBuoy className="w-4 h-4" />
            <span className="hidden sm:inline">Help</span>
          </button>

          <Link
            href="/simulator"
            className="hidden sm:flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-[#FF6600] bg-orange-50 hover:bg-orange-100 rounded-full border border-orange-200 transition-colors shrink-0"
          >
            <Smartphone className="w-3.5 h-3.5" />
            <span>Field App</span>
          </Link>

          <button
            onClick={requestReset}
            title="Reset All Demo Data"
            aria-label="Reset demo data"
            className="hidden sm:flex items-center gap-1.5 px-3 min-h-[40px] text-xs font-semibold text-gray-700 bg-gray-100 hover:bg-gray-200 rounded-full border border-gray-200 transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6600]"
          >
            <RefreshCw className={`w-3 h-3 text-[#FF6600] ${resetting ? "animate-spin" : ""}`} />
            <span>Reset Demo</span>
          </button>

          <div className="relative hidden md:block shrink-0">
            <button
              aria-label="Notifications"
              className="w-9 h-9 rounded-full bg-gray-100 hover:bg-gray-200 flex items-center justify-center text-gray-600 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6600]"
            >
              <Bell className="w-4 h-4" />
            </button>
            <span className="absolute top-0.5 right-0.5 w-2 h-2 rounded-full bg-[#FF6600] ring-2 ring-white" />
          </div>

          {/* User Profile & Account Switcher Dropdown */}
          <div className="relative shrink-0" ref={userMenuRef}>
            <button
              onClick={() => setIsUserMenuOpen(!isUserMenuOpen)}
              className="flex items-center gap-2 pl-1.5 pr-2 py-1 rounded-full hover:bg-gray-100 border border-transparent hover:border-gray-200 transition-all text-left"
            >
              <img
                src={activeUser?.avatar || "https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=100&auto=format&fit=crop&q=80"}
                alt={activeUser?.name || "User"}
                className="w-8 h-8 rounded-full object-cover ring-2 ring-orange-500/30"
              />
              <div className="hidden lg:flex flex-col text-left max-w-[120px]">
                <span className="text-xs font-bold text-gray-900 leading-none truncate">
                  {activeUser?.name || "User"}
                </span>
                <span className="text-[10px] text-gray-500 font-medium mt-0.5 truncate">
                  {activeUser?.role || "Staff"}
                </span>
              </div>
              <ChevronDown className={`w-3.5 h-3.5 text-gray-400 transition-transform ${isUserMenuOpen ? "rotate-180" : ""}`} />
            </button>

            {isUserMenuOpen && (
              <div className="absolute top-full right-0 mt-2 w-80 max-w-[calc(100vw-2rem)] bg-white rounded-2xl shadow-2xl border border-gray-200 p-3 z-50">
                <div className="flex items-center justify-between pb-2 border-b border-gray-100 mb-2">
                  <div className="flex flex-col">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-gray-400">
                      Switch Active Role / User
                    </span>
                    <span className="text-[11px] text-gray-500">
                      Simulate user views &amp; permissions
                    </span>
                  </div>
                  <Link
                    href="/settings"
                    onClick={() => setIsUserMenuOpen(false)}
                    className="p-1 hover:bg-gray-100 rounded-lg text-gray-500 hover:text-[#FF6600]"
                    title="Manage User Permissions in Settings"
                  >
                    <Settings className="w-4 h-4" />
                  </Link>
                </div>

                <div className="space-y-1.5 max-h-72 overflow-y-auto">
                  {allUsers.map((u) => {
                    const isSelected = activeUser?.id === u.id;
                    return (
                      <button
                        key={u.id}
                        onClick={() => handleSwitchUser(u.id)}
                        className={`w-full flex items-center justify-between p-2 rounded-xl text-left transition-all ${
                          isSelected
                            ? "bg-orange-50/80 border border-orange-200"
                            : "hover:bg-gray-50 border border-transparent"
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <img
                            src={u.avatar}
                            alt={u.name}
                            className="w-7 h-7 rounded-full object-cover shrink-0"
                          />
                          <div className="min-w-0">
                            <div className="text-xs font-bold text-gray-900 truncate flex items-center gap-1.5">
                              <span>{u.name}</span>
                              {isSelected && <Check className="w-3.5 h-3.5 text-[#FF6600]" />}
                            </div>
                            <div className="text-[10px] text-gray-500 truncate">{u.assignedSite}</div>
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
                    Role-based access active
                  </span>
                  <Link
                    href="/settings"
                    onClick={() => setIsUserMenuOpen(false)}
                    className="font-bold text-[#FF6600] hover:underline"
                  >
                    Permissions &rarr;
                  </Link>
                </div>
              </div>
            )}
          </div>
        </header>

        {/* Main App Content Viewport */}
        <main className="flex-1 overflow-y-auto overflow-x-hidden min-w-0">
          <div className="max-w-[1400px] w-full mx-auto p-4 sm:p-6 lg:p-8">{children}</div>
        </main>
      </div>

      {/* Global search (Ctrl+K) */}
      <GlobalSearch open={searchOpen} onClose={() => setSearchOpen(false)} />

      {/* Help / Getting Started */}
      <HelpModal open={helpOpen} onClose={() => setHelpOpen(false)} />

      {/* Reset confirmation — many hands use this demo, no instant wipes */}
      {resetConfirmOpen && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center px-4" role="dialog" aria-modal="true" aria-label="Confirm reset">
          <button
            aria-label="Cancel reset"
            onClick={() => setResetConfirmOpen(false)}
            className="absolute inset-0 bg-black/50 backdrop-blur-[2px] cursor-default"
          />
          <div className="relative w-full max-w-sm bg-white rounded-3xl shadow-2xl border border-gray-200 p-6">
            <span className="w-12 h-12 rounded-2xl bg-red-50 border border-red-100 flex items-center justify-center text-red-500 mb-4">
              <AlertTriangle className="w-6 h-6" />
            </span>
            <h2 className="text-lg font-extrabold tracking-tight font-[family-name:var(--font-display)] text-gray-900">
              Reset all demo data?
            </h2>
            <p className="text-sm text-gray-500 mt-2 leading-relaxed">
              This resets the shared demo data for EVERYONE using this software —
              boilers, staff, expenses and everything else goes back to how it
              started, on every device.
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
          </div>
        </div>
      )}
    </div>
  );
}
