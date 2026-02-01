'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  LayoutDashboard,
  BookOpen,
  ClipboardList,
  CreditCard,
  MessageSquare,
  FileText,
  Calendar,
  Settings,
  LogOut,
  ChevronLeft,
  Menu,
  X,
  Sparkles,
  AlertTriangle,
} from 'lucide-react';
import { useAuth } from '@/lib/hooks/useAuth';
import { useAppStore } from '@/lib/stores/appStore';
import { cn, getInitials } from '@/lib/utils';

interface NavItem {
  name: string;
  href: string;
  icon: React.ElementType;
  badge?: number | string;
  isNew?: boolean;
}

const navigation: NavItem[] = [
  { name: 'Dashboard', href: '/', icon: LayoutDashboard },
  { name: 'Topics', href: '/topics', icon: BookOpen },
  { name: 'Schedule', href: '/schedule', icon: Calendar, isNew: true },
  { name: 'QBank', href: '/qbank', icon: ClipboardList },
  { name: 'Anki', href: '/anki', icon: CreditCard },
  { name: 'Chat', href: '/chat', icon: MessageSquare },
  { name: 'Tests', href: '/tests', icon: FileText },
];

const bottomNavigation: NavItem[] = [
  { name: 'Settings', href: '/settings', icon: Settings },
];

function NavLink({
  item,
  isActive,
  isCollapsed,
}: {
  item: NavItem;
  isActive: boolean;
  isCollapsed: boolean;
}) {
  return (
    <Link
      href={item.href}
      className={cn(
        'group flex items-center gap-3 px-3 py-2.5 rounded-lg transition-all duration-200 relative',
        isActive
          ? 'bg-primary-50 text-primary-700 font-medium'
          : 'text-surface-600 hover:bg-surface-100 hover:text-surface-900',
        isCollapsed && 'justify-center'
      )}
      title={isCollapsed ? item.name : undefined}
    >
      <item.icon
        size={20}
        className={cn(
          'flex-shrink-0 transition-colors',
          isActive ? 'text-primary-600' : 'text-surface-500 group-hover:text-surface-700'
        )}
      />
      {!isCollapsed && (
        <>
          <span className="flex-1">{item.name}</span>
          {item.badge !== undefined && (
            <span className="badge-danger text-xs">{item.badge}</span>
          )}
          {item.isNew && (
            <span className="flex items-center gap-1 text-xs text-accent-600 bg-accent-50 px-1.5 py-0.5 rounded-full">
              <Sparkles size={10} />
              New
            </span>
          )}
        </>
      )}

      {/* Collapsed state tooltips */}
      {isCollapsed && (
        <div className="absolute left-full ml-3 px-2 py-1 bg-surface-800 text-white text-sm rounded opacity-0 invisible group-hover:opacity-100 group-hover:visible transition-all whitespace-nowrap z-50">
          {item.name}
          {item.badge !== undefined && ` (${item.badge})`}
        </div>
      )}
    </Link>
  );
}

export default function Sidebar() {
  const pathname = usePathname();
  const { user, signOut } = useAuth();
  const { sidebarOpen, toggleSidebar, setSidebarOpen, dashboardStats } = useAppStore();
  const [isMobile, setIsMobile] = useState(false);

  // Detect mobile
  useEffect(() => {
    const checkMobile = () => {
      setIsMobile(window.innerWidth < 1024);
    };
    checkMobile();
    window.addEventListener('resize', checkMobile);
    return () => window.removeEventListener('resize', checkMobile);
  }, []);

  // Close sidebar on mobile navigation
  useEffect(() => {
    if (isMobile && sidebarOpen) {
      setSidebarOpen(false);
    }
  }, [pathname]);

  // Add open loops badge to topics
  const navWithBadges = navigation.map((item) => {
    if (item.name === 'Topics' && dashboardStats.openLoops > 0) {
      return { ...item, badge: dashboardStats.openLoops };
    }
    return item;
  });

  return (
    <>
      {/* Mobile menu button */}
      <button
        onClick={toggleSidebar}
        className="fixed top-4 left-4 z-50 p-2 rounded-lg bg-white shadow-card border border-surface-200 lg:hidden"
        aria-label="Toggle menu"
      >
        {sidebarOpen ? <X size={20} /> : <Menu size={20} />}
      </button>

      {/* Mobile overlay */}
      {sidebarOpen && isMobile && (
        <div
          className="fixed inset-0 z-40 bg-black/50 backdrop-blur-sm lg:hidden animate-fade-in"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside
        className={cn(
          'fixed inset-y-0 left-0 z-50 flex flex-col bg-white border-r border-surface-200 transition-all duration-300 ease-out',
          sidebarOpen ? 'w-64 translate-x-0' : '-translate-x-full lg:translate-x-0 lg:w-20',
          'lg:relative lg:z-0'
        )}
      >
        {/* Header */}
        <div className="flex items-center h-16 px-4 border-b border-surface-200">
          <Link
            href="/"
            className={cn(
              'flex items-center gap-3 transition-all',
              !sidebarOpen && 'lg:justify-center lg:w-full'
            )}
          >
            <div className="w-9 h-9 rounded-lg bg-gradient-to-br from-primary-600 to-primary-700 flex items-center justify-center shadow-sm flex-shrink-0">
              <span className="text-white font-bold text-sm">IC</span>
            </div>
            {sidebarOpen && (
              <div className="animate-fade-in">
                <span className="font-semibold text-surface-900">INI-CET</span>
                <span className="text-surface-400 font-normal"> Prep</span>
              </div>
            )}
          </Link>

          {/* Collapse button - desktop only */}
          <button
            onClick={toggleSidebar}
            className={cn(
              'hidden lg:flex p-1.5 rounded-lg hover:bg-surface-100 text-surface-400 hover:text-surface-600 transition-colors ml-auto',
              !sidebarOpen && 'lg:hidden'
            )}
            aria-label={sidebarOpen ? 'Collapse sidebar' : 'Expand sidebar'}
          >
            <ChevronLeft size={18} />
          </button>
        </div>

        {/* Main Navigation */}
        <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto scrollbar-thin">
          {navWithBadges.map((item) => {
            const isActive =
              pathname === item.href ||
              (item.href !== '/' && pathname.startsWith(item.href));

            return (
              <NavLink
                key={item.name}
                item={item}
                isActive={isActive}
                isCollapsed={!sidebarOpen}
              />
            );
          })}
        </nav>

        {/* Divider */}
        <div className="divider mx-3" />

        {/* Bottom Navigation */}
        <nav className="px-3 py-2 space-y-1">
          {bottomNavigation.map((item) => {
            const isActive = pathname === item.href;
            return (
              <NavLink
                key={item.name}
                item={item}
                isActive={isActive}
                isCollapsed={!sidebarOpen}
              />
            );
          })}
        </nav>

        {/* User section */}
        <div className="p-3 border-t border-surface-200">
          {user && (
            <div
              className={cn(
                'flex items-center gap-3 px-3 py-2 mb-2 rounded-lg bg-surface-50',
                !sidebarOpen && 'justify-center px-0'
              )}
            >
              <div className="w-9 h-9 rounded-full bg-gradient-to-br from-primary-500 to-primary-600 flex items-center justify-center flex-shrink-0 shadow-sm">
                <span className="text-white font-medium text-sm">
                  {getInitials(user.displayName || user.email || 'U', 1)}
                </span>
              </div>
              {sidebarOpen && (
                <div className="flex-1 min-w-0 animate-fade-in">
                  <p className="text-sm font-medium text-surface-900 truncate">
                    {user.displayName || 'User'}
                  </p>
                  <p className="text-xs text-surface-500 truncate">{user.email}</p>
                </div>
              )}
            </div>
          )}

          <button
            onClick={signOut}
            className={cn(
              'group flex items-center gap-3 w-full px-3 py-2.5 rounded-lg text-surface-600 hover:bg-danger-50 hover:text-danger-600 transition-colors',
              !sidebarOpen && 'justify-center'
            )}
            title={!sidebarOpen ? 'Sign Out' : undefined}
          >
            <LogOut
              size={20}
              className="flex-shrink-0 group-hover:text-danger-600 transition-colors"
            />
            {sidebarOpen && <span className="font-medium">Sign Out</span>}

            {/* Collapsed tooltip */}
            {!sidebarOpen && (
              <div className="absolute left-full ml-3 px-2 py-1 bg-surface-800 text-white text-sm rounded opacity-0 invisible group-hover:opacity-100 group-hover:visible transition-all whitespace-nowrap z-50">
                Sign Out
              </div>
            )}
          </button>
        </div>

        {/* Expand button - shown when collapsed on desktop */}
        {!sidebarOpen && (
          <button
            onClick={toggleSidebar}
            className="hidden lg:flex absolute top-1/2 -right-3 transform -translate-y-1/2 w-6 h-6 bg-white border border-surface-200 rounded-full items-center justify-center text-surface-400 hover:text-surface-600 hover:border-surface-300 shadow-sm transition-colors"
            aria-label="Expand sidebar"
          >
            <ChevronLeft size={14} className="rotate-180" />
          </button>
        )}
      </aside>
    </>
  );
}
