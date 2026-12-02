import { SidebarInset, SidebarProvider, SidebarTrigger } from "@/components/ui/sidebar";
import { Separator } from "@/components/ui/separator";
import { AppSidebar } from "@/components/app/app-sidebar";
import { isPlatformAdmin, listMemberships, requireTenantPage } from "@/server/tenancy/context";

export default async function AppLayout({ children }: LayoutProps<"/">) {
  const ctx = await requireTenantPage();
  const [memberships, admin] = await Promise.all([listMemberships(ctx.user.id), isPlatformAdmin(ctx.user.id)]);

  return (
    <SidebarProvider>
      <AppSidebar
        user={{ name: ctx.user.name, email: ctx.user.email }}
        activeTenantId={ctx.tenantId}
        workspaces={memberships
          .filter((m) => m.tenantStatus === "active")
          .map((m) => ({ tenantId: m.tenantId, tenantName: m.tenantName, role: m.role }))}
        permissions={[...ctx.permissions]}
        isPlatformAdmin={admin}
      />
      <SidebarInset>
        <header className="sticky top-0 z-20 flex h-14 shrink-0 items-center gap-2 border-b bg-background/85 px-4 backdrop-blur">
          <SidebarTrigger className="-ml-1" />
          <Separator orientation="vertical" className="mr-2 data-[orientation=vertical]:h-4" />
          <span className="truncate text-sm text-muted-foreground">{ctx.profile?.businessName}</span>
        </header>
        <div className="flex-1">{children}</div>
      </SidebarInset>
    </SidebarProvider>
  );
}
