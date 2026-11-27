"use client";

import * as React from "react";
import { Link, useLocation } from "react-router-dom";
import {
  ShieldCheck,
  LayoutDashboard,
  History,
  AlertTriangle,
  FileText,
  Users,
  Bot,
  ChevronRight,
  Database,
  Lock,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useSidebar } from "@/components/ui/app-1-utils/sidebar";
import { app1User } from "@/components/ui/app-1-utils/app-1-data";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";

interface NavItem {
  title: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
  badge?: string;
  isExternal?: boolean;
}

const NAV_ITEMS: NavItem[] = [
  {
    title: "Security overview",
    href: "/dashboard",
    icon: LayoutDashboard,
  },
  {
    title: "Audit logs",
    href: "/audit",
    icon: History,
    badge: "Live",
  },
  {
    title: "AI Security agent",
    href: "/agent",
    icon: Bot,
    badge: "Groq",
  },
  {
    title: "Incident investigations",
    href: "/incidents",
    icon: AlertTriangle,
  },
  {
    title: "Document lifecycle",
    href: "/documents",
    icon: FileText,
  },
  {
    title: "Access control (RBAC)",
    href: "/admin/users",
    icon: Users,
  },
];

export function App1Sidebar() {
  const { open } = useSidebar();
  const location = useLocation();

  return (
    <aside
      className={cn(
        "relative flex flex-col border-r border-light-border dark:border-dark-border bg-light-surface-1 dark:bg-dark-surface-1 transition-all duration-200 select-none z-20 shrink-0",
        open ? "w-64" : "w-16"
      )}
    >
      {/* Brand Header */}
      <div className="flex h-16 items-center border-b border-light-border dark:border-dark-border px-3.5 gap-3">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-btn bg-brand-accent/10 border border-brand-accent/25 text-brand-accent shadow-sm">
          <ShieldCheck className="h-5 w-5" />
        </div>
        {open && (
          <div className="min-w-0 flex-1 overflow-hidden transition-opacity duration-150">
            <p className="truncate text-sm font-semibold tracking-tight text-light-text-primary dark:text-dark-text-primary">
              Audit Logger
            </p>
            <p className="truncate text-[11px] font-medium text-light-text-secondary dark:text-dark-text-secondary font-mono">
              SecOps Platform
            </p>
          </div>
        )}
      </div>

      {/* Main Navigation */}
      <nav className="flex-1 space-y-1 p-2.5 overflow-y-auto">
        <div className="mb-2 px-2">
          {open ? (
            <p className="text-[10px] font-semibold uppercase tracking-wider text-light-text-muted dark:text-dark-text-muted">
              Security operations
            </p>
          ) : (
            <div className="h-px bg-light-border dark:bg-dark-border my-1" />
          )}
        </div>

        {NAV_ITEMS.map((item) => {
          const isActive = location.pathname === item.href;
          const Icon = item.icon;

          return (
            <Link
              key={item.href}
              to={item.href}
              title={!open ? item.title : undefined}
              className={cn(
                "group flex items-center gap-3 rounded-btn px-2.5 py-2 text-xs font-medium transition-colors",
                isActive
                  ? "bg-brand-accent/10 text-brand-accent border border-brand-accent/25 font-semibold"
                  : "text-light-text-secondary dark:text-dark-text-secondary hover:bg-light-surface-2 dark:hover:bg-dark-surface-2 hover:text-light-text-primary dark:hover:text-dark-text-primary"
              )}
            >
              <Icon
                className={cn(
                  "h-4 w-4 shrink-0 transition-colors",
                  isActive ? "text-brand-accent" : "text-light-text-muted dark:text-dark-text-muted group-hover:text-light-text-primary dark:group-hover:text-dark-text-primary"
                )}
              />
              {open && (
                <>
                  <span className="truncate flex-1">{item.title}</span>
                  {item.badge && (
                    <Badge
                      variant={isActive ? "default" : "secondary"}
                      className="h-4 px-1 text-[9px] font-mono font-medium"
                    >
                      {item.badge}
                    </Badge>
                  )}
                </>
              )}
            </Link>
          );
        })}
      </nav>

      {/* System Integrity Footer */}
      <div className="border-t border-light-border dark:border-dark-border p-2.5">
        {open ? (
          <div className="rounded-card border border-light-border dark:border-dark-border bg-light-surface-2/60 dark:bg-dark-surface-2/60 p-2.5 mb-2">
            <div className="flex items-center justify-between text-[11px] font-mono text-light-text-secondary dark:text-dark-text-secondary mb-1">
              <span className="flex items-center gap-1.5">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                Ledger Sync
              </span>
              <span className="text-[10px]">100%</span>
            </div>
            <div className="h-1 w-full rounded-full bg-light-surface-3 dark:bg-dark-surface-3 overflow-hidden">
              <div className="h-full bg-emerald-500 rounded-full w-full" />
            </div>
          </div>
        ) : null}

        {/* User Card */}
        <div
          className={cn(
            "flex items-center gap-2.5 rounded-btn p-1.5",
            open ? "hover:bg-light-surface-2 dark:hover:bg-dark-surface-2 transition-colors cursor-pointer" : "justify-center"
          )}
        >
          <Avatar className="h-8 w-8 shrink-0 border border-light-border dark:border-dark-border">
            <AvatarImage
              src={app1User.avatar}
              alt={app1User.name}
              className="object-cover"
            />
            <AvatarFallback className="text-[10px] font-bold">
              {app1User.initials}
            </AvatarFallback>
          </Avatar>
          {open && (
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-semibold text-light-text-primary dark:text-dark-text-primary">
                {app1User.name}
              </p>
              <p className="truncate text-[10px] text-light-text-muted dark:text-dark-text-muted font-mono">
                {app1User.role}
              </p>
            </div>
          )}
        </div>
      </div>
    </aside>
  );
}
