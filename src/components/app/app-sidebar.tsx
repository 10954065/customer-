"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useTransition } from "react";
import { toast } from "sonner";
import {
  BarChart3,
  Bot,
  CalendarClock,
  Cake,
  Check,
  ChevronsUpDown,
  Gift,
  LayoutDashboard,
  ListChecks,
  LogOut,
  Megaphone,
  MessagesSquare,
  Plug,
  Plus,
  Settings,
  Shield,
  Star,
  UserCog,
  Users,
  UsersRound,
  Workflow,
  type LucideIcon,
} from "lucide-react";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarRail,
} from "@/components/ui/sidebar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { LogoMark } from "@/components/brand/logo";
import { NAV_GROUPS, type NavIcon } from "@/lib/navigation";
import { ROLE_LABELS, type Permission, type Role } from "@/lib/permissions";
import { signOut } from "@/lib/auth-client";
import { switchWorkspaceAction } from "@/app/(app)/actions";

const ICONS: Record<NavIcon, LucideIcon> = {
  overview: LayoutDashboard,
  customers: Users,
  segments: UsersRound,
  tasks: ListChecks,
  automation: Workflow,
  occasions: Cake,
  campaigns: Megaphone,
  messages: MessagesSquare,
  appointments: CalendarClock,
  loyalty: Gift,
  feedback: Star,
  ai: Bot,
  analytics: BarChart3,
  integrations: Plug,
  team: UserCog,
  settings: Settings,
};

export type SidebarWorkspace = { tenantId: string; tenantName: string; role: Role };

type Props = {
  user: { name: string; email: string };
  activeTenantId: string;
  workspaces: SidebarWorkspace[];
  permissions: Permission[];
  isPlatformAdmin: boolean;
};

function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join("");
}

export function AppSidebar({ user, activeTenantId, workspaces, permissions, isPlatformAdmin }: Props) {
  const pathname = usePathname();
  const router = useRouter();
  const [isSwitching, startTransition] = useTransition();
  const allowed = new Set(permissions);
  const active = workspaces.find((w) => w.tenantId === activeTenantId);

  function switchTo(tenantId: string) {
    if (tenantId === activeTenantId) return;
    startTransition(async () => {
      const res = await switchWorkspaceAction(tenantId);
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      router.push("/overview");
      router.refresh();
    });
  }

  async function handleSignOut() {
    await signOut();
    router.replace("/login");
    router.refresh();
  }

  return (
    <Sidebar collapsible="icon">
      <SidebarHeader>
        <SidebarMenu>
          <SidebarMenuItem>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <SidebarMenuButton size="lg" disabled={isSwitching} className="data-[state=open]:bg-sidebar-accent">
                  <LogoMark className="size-8" />
                  <div className="grid flex-1 text-left leading-tight">
                    <span className="truncate font-semibold">{active?.tenantName ?? "Workspace"}</span>
                    <span className="truncate text-xs text-muted-foreground">
                      {active ? ROLE_LABELS[active.role] : ""}
                    </span>
                  </div>
                  <ChevronsUpDown className="ml-auto size-4 text-muted-foreground" />
                </SidebarMenuButton>
              </DropdownMenuTrigger>
              <DropdownMenuContent className="w-64" align="start">
                <DropdownMenuLabel className="text-xs text-muted-foreground">Workspaces</DropdownMenuLabel>
                {workspaces.map((w) => (
                  <DropdownMenuItem key={w.tenantId} onSelect={() => switchTo(w.tenantId)}>
                    <span className="truncate">{w.tenantName}</span>
                    {w.tenantId === activeTenantId && <Check className="ml-auto size-4" />}
                  </DropdownMenuItem>
                ))}
                <DropdownMenuSeparator />
                <DropdownMenuItem asChild>
                  <Link href="/onboarding?new=1">
                    <Plus className="size-4" /> Create another workspace
                  </Link>
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>

      <SidebarContent>
        {NAV_GROUPS.map((group) => {
          const items = group.items.filter((i) => !i.permission || allowed.has(i.permission));
          if (items.length === 0) return null;
          return (
            <SidebarGroup key={group.label}>
              <SidebarGroupLabel>{group.label}</SidebarGroupLabel>
              <SidebarMenu>
                {items.map((item) => {
                  const Icon = ICONS[item.icon];
                  const isActive = pathname === item.href || pathname.startsWith(`${item.href}/`);
                  return (
                    <SidebarMenuItem key={item.href}>
                      <SidebarMenuButton asChild isActive={isActive} tooltip={item.label}>
                        <Link href={item.href}>
                          <Icon />
                          <span>{item.label}</span>
                        </Link>
                      </SidebarMenuButton>
                    </SidebarMenuItem>
                  );
                })}
              </SidebarMenu>
            </SidebarGroup>
          );
        })}
        {isPlatformAdmin && (
          <SidebarGroup>
            <SidebarGroupLabel>Sunleon</SidebarGroupLabel>
            <SidebarMenu>
              <SidebarMenuItem>
                <SidebarMenuButton asChild isActive={pathname.startsWith("/admin")} tooltip="Platform admin">
                  <Link href="/admin">
                    <Shield />
                    <span>Platform admin</span>
                  </Link>
                </SidebarMenuButton>
              </SidebarMenuItem>
            </SidebarMenu>
          </SidebarGroup>
        )}
      </SidebarContent>

      <SidebarFooter>
        <SidebarMenu>
          <SidebarMenuItem>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <SidebarMenuButton size="lg">
                  <Avatar className="size-8 rounded-lg">
                    <AvatarFallback className="rounded-lg bg-secondary text-xs">{initials(user.name)}</AvatarFallback>
                  </Avatar>
                  <div className="grid flex-1 text-left text-sm leading-tight">
                    <span className="truncate font-medium">{user.name}</span>
                    <span className="truncate text-xs text-muted-foreground">{user.email}</span>
                  </div>
                  <ChevronsUpDown className="ml-auto size-4 text-muted-foreground" />
                </SidebarMenuButton>
              </DropdownMenuTrigger>
              <DropdownMenuContent className="w-56" align="end" side="top">
                {allowed.has("billing.manage") && (
                  <DropdownMenuItem asChild>
                    <Link href="/settings/billing">Subscription &amp; billing</Link>
                  </DropdownMenuItem>
                )}
                <DropdownMenuItem onSelect={handleSignOut}>
                  <LogOut className="size-4" /> Sign out
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  );
}
