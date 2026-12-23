'use client';

import * as React from 'react';
import { usePathname, useRouter } from 'next/navigation';
import {
  Users,
  UserCog,
  LayoutDashboard,
  ChevronLeft,
  ChevronRight,
  Menu,
  Search,
  KeyRound,
  QrCode,
  Settings,
  FileCheck2,
  Activity,
  LogOut,
} from 'lucide-react';
import Link from 'next/link';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { useIsMobile } from '@/hooks/use-mobile';
import { Toaster } from '@/components/ui/sonner';
import { toast } from 'sonner';
import { IdentiqaBrand, IdentiqaFooter } from '@/components/brand/identiqa-brand';

interface UserInfo {
  id: number;
  username: string;
  name: string;
  role: string;
}

const ROLE_LABELS: Record<string, string> = {
  admin: 'Administrator',
  receptionist: 'Receptionist',
  security: 'Security Guard',
  employee: 'Host / Employee',
  visitor: 'Visitor',
};

const ROLE_COLORS: Record<string, string> = {
  admin: 'bg-slate-900',
  receptionist: 'bg-indigo-600',
  security: 'bg-emerald-600',
  employee: 'bg-blue-600',
  visitor: 'bg-amber-600',
};

const ROLE_BADGE_COLORS: Record<string, string> = {
  admin: 'text-slate-700 bg-slate-100 dark:text-slate-200 dark:bg-slate-800',
  receptionist: 'text-indigo-700 bg-indigo-50 dark:text-indigo-300 dark:bg-indigo-950/50',
  security: 'text-emerald-700 bg-emerald-50 dark:text-emerald-300 dark:bg-emerald-950/50',
  employee: 'text-blue-700 bg-blue-50 dark:text-blue-300 dark:bg-blue-950/50',
  visitor: 'text-amber-700 bg-amber-50 dark:text-amber-300 dark:bg-amber-950/50',
};

interface NavItem {
  title: string;
  href: string;
  icon: React.ElementType;
  roles?: string[];
}

const navItems: NavItem[] = [
  { title: 'Admin Dashboard', href: '/admin', icon: LayoutDashboard, roles: ['admin'] },
  { title: 'Reception Desk', href: '/receptionist', icon: FileCheck2, roles: ['admin'] },
  { title: 'Visitor History', href: '/management/visitor-query', icon: Search, roles: ['admin'] },
  { title: 'User Management', href: '/admin/users', icon: UserCog, roles: ['admin'] },
  { title: 'Host Directory', href: '/admin/host-contacts', icon: Users, roles: ['admin'] },
  { title: 'Audit Logs', href: '/admin/audit-logs', icon: Activity, roles: ['admin'] },
  { title: 'Registration QR', href: '/admin/qrcode', icon: QrCode, roles: ['admin'] },
  { title: 'Settings', href: '/admin/settings', icon: Settings, roles: ['admin'] },
];

export function AppLayout({ children }: { children: React.ReactNode }) {
  const [user, setUser] = React.useState<UserInfo | null>(null);
  const [collapsed, setCollapsed] = React.useState(false);
  const [mobileOpen, setMobileOpen] = React.useState(false);
  const [mounted, setMounted] = React.useState(false);
  const [passwordDialogOpen, setPasswordDialogOpen] = React.useState(false);
  const [passwordForm, setPasswordForm] = React.useState({
    oldPassword: '',
    newPassword: '',
    confirmPassword: '',
  });
  const [changingPassword, setChangingPassword] = React.useState(false);
  const pathname = usePathname();
  const router = useRouter();
  const isMobile = useIsMobile();

  const isPublicPage =
    pathname.startsWith('/public/') ||
    pathname === '/public' ||
    pathname.startsWith('/visitor-board') ||
    pathname === '/login' ||
    pathname === '/change-password';

  React.useEffect(() => {
    setMounted(true);
    if (!isPublicPage) {
      fetchUserInfo();
    }
  }, [isPublicPage, pathname]);

  const fetchUserInfo = async () => {
    try {
      const response = await fetch('/api/auth/me');
      if (response.ok) {
        const data = await response.json();
        setUser(data);
      } else {
        window.location.href = '/login';
      }
    } catch {
      window.location.href = '/login';
    }
  };

  const handleLogout = async () => {
    try {
      await fetch('/api/auth/logout', { method: 'POST' });
      router.push('/login');
    } catch {
      toast.error('Failed to sign out');
    }
  };

  const handleChangePassword = async () => {
    if (!passwordForm.oldPassword || !passwordForm.newPassword || !passwordForm.confirmPassword) {
      toast.error('Please fill in all password fields.');
      return;
    }
    if (passwordForm.newPassword !== passwordForm.confirmPassword) {
      toast.error('New password and confirmation do not match.');
      return;
    }
    if (passwordForm.newPassword.length < 8) {
      toast.error('Password must be at least 8 characters.');
      return;
    }

    setChangingPassword(true);
    try {
      const response = await fetch('/api/auth/change-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          oldPassword: passwordForm.oldPassword,
          newPassword: passwordForm.newPassword,
        }),
      });

      if (response.ok) {
        toast.success('Password updated successfully.');
        setPasswordDialogOpen(false);
        setPasswordForm({ oldPassword: '', newPassword: '', confirmPassword: '' });
      } else {
        const err = await response.json();
        toast.error(err.error || 'Failed to update password.');
      }
    } catch {
      toast.error('Network error while updating password.');
    } finally {
      setChangingPassword(false);
    }
  };

  const filteredNavItems = React.useMemo(() => {
    if (!user) return [];
    return navItems.filter((item) => !item.roles || item.roles.includes(user.role));
  }, [user]);

  if (isPublicPage) {
    return (
      <>
        {children}
        <Toaster />
      </>
    );
  }

  if (!mounted || !user) {
    return (
      <div className="flex h-screen w-screen overflow-hidden bg-slate-50 dark:bg-slate-900">
        <aside className="hidden md:flex flex-col border-r border-slate-200/80 dark:border-slate-800 w-64 bg-white dark:bg-slate-950 shrink-0 p-4">
          <div className="h-10 w-44 rounded-lg bg-slate-200 dark:bg-slate-800 animate-pulse mb-6" />
          <div className="space-y-2">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="h-9 rounded-lg bg-slate-100 dark:bg-slate-800/60 animate-pulse" />
            ))}
          </div>
        </aside>
        <div className="flex-1 flex flex-col">
          <header className="h-14 border-b border-slate-200/80 bg-white dark:bg-slate-950" />
          <main className="flex-1 p-6">
            <div className="h-32 rounded-xl bg-slate-200/60 dark:bg-slate-800 animate-pulse" />
          </main>
        </div>
        <Toaster />
      </div>
    );
  }

  const showCollapsed = collapsed && !isMobile;

  const SidebarContent = () => (
    <div className="flex h-full flex-col bg-white dark:bg-slate-950">
      <div className="flex h-16 items-center px-4 border-b border-slate-100 dark:border-slate-800/80">
        {showCollapsed ? (
          <div className="mx-auto flex h-8 px-2 items-center justify-center rounded-lg bg-slate-900 text-white text-xs font-bold tracking-widest">
            IDQ
          </div>
        ) : (
          <IdentiqaBrand compact />
        )}
      </div>

      <nav className="flex-1 overflow-y-auto py-3 px-2.5">
        <ul className="space-y-1">
          {filteredNavItems.map((item) => {
            const isActive =
              pathname === item.href ||
              (item.href !== '/' && pathname.startsWith(`${item.href}/`));
            return (
              <li key={item.href}>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Link
                      href={item.href}
                      onClick={() => isMobile && setMobileOpen(false)}
                      className={cn(
                        'group relative flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors',
                        isActive
                          ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                          : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800/60 dark:hover:text-slate-100',
                        showCollapsed && 'justify-center px-2'
                      )}
                    >
                      <item.icon className="h-4 w-4 shrink-0" />
                      {!showCollapsed && <span className="truncate">{item.title}</span>}
                    </Link>
                  </TooltipTrigger>
                  {showCollapsed && (
                    <TooltipContent side="right" className="text-xs font-medium">
                      {item.title}
                    </TooltipContent>
                  )}
                </Tooltip>
              </li>
            );
          })}
        </ul>
      </nav>

      {!showCollapsed && (
        <div className="border-t border-slate-100 dark:border-slate-800/80 p-3">
          <div className="flex items-center gap-3 rounded-lg bg-slate-50 dark:bg-slate-900 px-3 py-2">
            <Avatar className="h-8 w-8 shrink-0">
              <AvatarFallback className={cn('text-white text-xs font-semibold', ROLE_COLORS[user.role] || 'bg-slate-700')}>
                {user.name.charAt(0).toUpperCase()}
              </AvatarFallback>
            </Avatar>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium truncate text-slate-900 dark:text-slate-100">{user.name}</p>
              <span className={cn('inline-block rounded px-1.5 py-0.5 text-[10px] font-semibold', ROLE_BADGE_COLORS[user.role] || '')}>
                {ROLE_LABELS[user.role] || user.role}
              </span>
            </div>
          </div>
        </div>
      )}

      {!isMobile && (
        <div className="border-t border-slate-100 dark:border-slate-800/80 p-2">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setCollapsed(!collapsed)}
            className="w-full justify-center text-slate-400 hover:text-slate-700 h-8"
          >
            {collapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
          </Button>
        </div>
      )}
    </div>
  );

  return (
    <div className="flex h-screen w-screen overflow-hidden bg-slate-50 dark:bg-slate-950">
      {isMobile && mobileOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/40 backdrop-blur-xs"
          onClick={() => setMobileOpen(false)}
        />
      )}

      <aside
        className={cn(
          'flex flex-col border-r border-slate-200/80 dark:border-slate-800 transition-all duration-200 z-50 shrink-0',
          isMobile
            ? `fixed inset-y-0 left-0 w-72 shadow-2xl ${mobileOpen ? 'translate-x-0' : '-translate-x-full'}`
            : showCollapsed
              ? 'w-[64px]'
              : 'w-[250px]'
        )}
      >
        <SidebarContent />
      </aside>

      <div className="flex flex-1 flex-col overflow-hidden min-w-0">
        <header className="flex h-14 items-center justify-between border-b border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-950 px-4 shrink-0 z-30">
          <div className="flex items-center gap-3">
            {isMobile && (
              <Button variant="ghost" size="icon" onClick={() => setMobileOpen(true)} className="h-8 w-8">
                <Menu className="h-4 w-4" />
              </Button>
            )}
            <div className="hidden sm:flex items-center gap-2 text-xs text-slate-500">
              <span className="font-semibold text-slate-800 dark:text-slate-200">Identiqa Technologies</span>
              <span>/</span>
              <span>{ROLE_LABELS[user.role] || user.role} Console</span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Link href="/public/appointment" target="_blank">
              <Button variant="outline" size="sm" className="hidden md:inline-flex h-8 text-xs">
                Public Registration Portal
              </Button>
            </Link>

            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" className="flex items-center gap-2.5 px-2 h-9 rounded-lg">
                  <Avatar className="h-7 w-7">
                    <AvatarFallback className={cn('text-white text-[11px] font-semibold', ROLE_COLORS[user.role] || 'bg-slate-700')}>
                      {user.name.charAt(0).toUpperCase()}
                    </AvatarFallback>
                  </Avatar>
                  <div className="hidden md:flex flex-col items-start gap-0.5">
                    <span className="text-xs font-semibold leading-none text-slate-800 dark:text-slate-200">
                      {user.name}
                    </span>
                    <span className="text-[10px] text-slate-500 leading-none">
                      @{user.username}
                    </span>
                  </div>
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-56">
                <DropdownMenuLabel>
                  <div className="flex flex-col">
                    <span className="text-sm font-semibold">{user.name}</span>
                    <span className="text-xs font-normal text-muted-foreground">
                      @{user.username} · {ROLE_LABELS[user.role] || user.role}
                    </span>
                  </div>
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuItem className="cursor-pointer gap-2" onClick={() => setPasswordDialogOpen(true)}>
                  <KeyRound className="h-4 w-4 text-slate-500" />
                  Change Password
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  onClick={handleLogout}
                  className="text-red-600 cursor-pointer gap-2 focus:bg-red-50 focus:text-red-700"
                >
                  <LogOut className="h-4 w-4" />
                  Sign Out
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </header>

        <main className="flex-1 overflow-auto flex flex-col">
          <div className="flex-1 p-6">{children}</div>
          <IdentiqaFooter />
        </main>
      </div>

      <Dialog open={passwordDialogOpen} onOpenChange={setPasswordDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Change Password</DialogTitle>
            <DialogDescription>Enter your current password and choose a strong new password.</DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="space-y-1.5">
              <Label htmlFor="oldPassword">Current Password</Label>
              <Input
                id="oldPassword"
                type="password"
                value={passwordForm.oldPassword}
                onChange={(e) => setPasswordForm({ ...passwordForm, oldPassword: e.target.value })}
                placeholder="Enter current password"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="newPassword">New Password</Label>
              <Input
                id="newPassword"
                type="password"
                value={passwordForm.newPassword}
                onChange={(e) => setPasswordForm({ ...passwordForm, newPassword: e.target.value })}
                placeholder="Minimum 8 characters"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="confirmPassword">Confirm New Password</Label>
              <Input
                id="confirmPassword"
                type="password"
                value={passwordForm.confirmPassword}
                onChange={(e) => setPasswordForm({ ...passwordForm, confirmPassword: e.target.value })}
                placeholder="Re-enter new password"
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setPasswordDialogOpen(false)}>
              Cancel
            </Button>
            <Button onClick={handleChangePassword} disabled={changingPassword}>
              {changingPassword ? 'Saving...' : 'Update Password'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Toaster />
    </div>
  );
}
