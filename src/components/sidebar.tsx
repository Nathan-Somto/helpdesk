"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  MessageSquare,
  Users,
  BookOpen,
  Sliders,
  UserCheck,
  CreditCard,
  Settings,
  ChevronLeft,
  ChevronRight,
  Lock,
} from "lucide-react";
import { OrganizationSwitcher, UserButton, useOrganization } from "@clerk/nextjs";
import { useQuery } from "convex/react";
import { api } from "../../convex/_generated/api";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import { useGate } from "@/hooks/use-gate";
import { type Feature } from "@/lib/gates";

const NAV_ITEMS: {
  label: string;
  href: string;
  icon: React.ElementType;
  feature: Feature;
}[] = [
  { label: "Inbox", href: "/inbox", icon: MessageSquare, feature: "inbox" },
  { label: "Leads", href: "/leads", icon: Users, feature: "leads" },
  {
    label: "Knowledge Base",
    href: "/knowledge-base",
    icon: BookOpen,
    feature: "knowledge-base",
  },
  { label: "Widget", href: "/widget", icon: Sliders, feature: "widget" },
  { label: "Team", href: "/team", icon: UserCheck, feature: "team" },
  { label: "Billing", href: "/billing", icon: CreditCard, feature: "billing" },
  {
    label: "Settings",
    href: "/settings",
    icon: Settings,
    feature: "settings",
  },
];

const SIDEBAR_KEY = "helpdesk:sidebar:collapsed";

export function Sidebar() {
  const [collapsed, setCollapsed] = useState(false);
  const pathname = usePathname();
  const { organization } = useOrganization();
  const unreadCount =
    useQuery(
      api.inbox.getUnreadCount,
      organization ? { clerkOrgId: organization.id } : "skip",
    ) ?? 0;

  useEffect(() => {
    const stored = localStorage.getItem(SIDEBAR_KEY);
    if (stored !== null) setCollapsed(stored === "true");
  }, []);

  function toggleCollapsed() {
    setCollapsed((prev) => {
      const next = !prev;
      localStorage.setItem(SIDEBAR_KEY, String(next));
      return next;
    });
  }

  return (
    <TooltipProvider delayDuration={200}>
      <aside
        className={cn(
          "flex flex-col h-full border-r-2 border-border bg-sidebar transition-all duration-200",
          collapsed ? "w-16" : "w-60"
        )}
      >
        {/* Toggle */}
        <div className="flex items-center justify-between p-3 border-b-2 border-border">
          {!collapsed && (
            <span className="font-bold text-sm text-sidebar-foreground truncate">
              Helpdesk
            </span>
          )}
          <button
            onClick={toggleCollapsed}
            className={cn(
              "p-1.5 rounded border-2 border-border bg-background hover:bg-muted transition-colors",
              collapsed && "mx-auto"
            )}
          >
            {collapsed ? (
              <ChevronRight className="w-4 h-4" />
            ) : (
              <ChevronLeft className="w-4 h-4" />
            )}
          </button>
        </div>

        {/* Nav */}
        <nav className="flex-1 p-2 space-y-1 overflow-y-auto">
          {NAV_ITEMS.map((item) => (
            <GatedNavItem
              key={item.href}
              {...item}
              collapsed={collapsed}
              active={pathname.startsWith(item.href)}
              badge={item.feature === "inbox" && unreadCount > 0 ? unreadCount : undefined}
            />
          ))}
        </nav>

        {/* Bottom */}
        <div
          className={cn(
            "p-3 border-t-2 border-border space-y-2",
            collapsed ? "flex flex-col items-center" : ""
          )}
        >
          <OrganizationSwitcher
            appearance={{
              elements: {
                rootBox: collapsed ? "w-8 overflow-hidden" : "w-full",
                organizationSwitcherTrigger: cn(
                  "border-2 border-border w-full text-left text-sm font-medium",
                  collapsed && "!p-1 justify-center"
                ),
              },
            }}
            hidePersonal
          />
          <div className={cn("flex", collapsed ? "justify-center" : "")}>
            <UserButton
              appearance={{
                elements: {
                  avatarBox: "w-8 h-8 border-2 border-border",
                },
              }}
            />
          </div>
        </div>
      </aside>
    </TooltipProvider>
  );
}

function GatedNavItem({
  label,
  href,
  icon: Icon,
  feature,
  collapsed,
  active,
  badge,
}: {
  label: string;
  href: string;
  icon: React.ElementType;
  feature: Feature;
  collapsed: boolean;
  active: boolean;
  badge?: number;
}) {
  const { allowed, loading } = useGate(feature);

  const inner = (
    <div
      className={cn(
        "flex items-center gap-3 px-3 py-2 rounded border-2 transition-colors font-medium text-sm",
        collapsed ? "justify-center px-2" : "",
        active && allowed
          ? "bg-primary text-primary-foreground border-primary shadow-sm"
          : allowed
            ? "border-transparent hover:border-border hover:bg-muted text-sidebar-foreground"
            : "border-transparent text-muted-foreground cursor-not-allowed opacity-60"
      )}
    >
      <Icon className="w-4 h-4 shrink-0" />
      {!collapsed && <span className="truncate">{label}</span>}
      {!collapsed && !loading && !allowed && (
        <Lock className="w-3 h-3 ml-auto shrink-0" />
      )}
      {badge !== undefined && (
        <span
          className={cn(
            "ml-auto shrink-0 min-w-[18px] h-[18px] flex items-center justify-center text-[10px] font-bold border border-border px-1",
            active && allowed
              ? "bg-primary-foreground text-primary"
              : "bg-primary text-primary-foreground",
          )}
        >
          {badge > 99 ? "99+" : badge}
        </span>
      )}
    </div>
  );

  if (collapsed) {
    return (
      <Tooltip>
        <TooltipTrigger asChild>
          {allowed ? (
            <Link href={href}>{inner}</Link>
          ) : (
            <div>{inner}</div>
          )}
        </TooltipTrigger>
        <TooltipContent side="right">
          <p className="font-medium">{label}</p>
          {!allowed && (
            <p className="text-xs text-muted-foreground">Upgrade required</p>
          )}
        </TooltipContent>
      </Tooltip>
    );
  }

  if (!allowed) return inner;
  return <Link href={href}>{inner}</Link>;
}
