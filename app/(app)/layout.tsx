import { requireSession } from "@/lib/auth";
import { GROUP_LABEL, ROLE_LABEL, navForRole, type NavItem } from "@/lib/rbac";
import { AppShell } from "@/components/layout/app-shell";
import { logout } from "@/app/actions/auth";
import { hospital } from "@/lib/env";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const { profile } = await requireSession();
  const items = navForRole(profile.role);
  const order: NavItem["group"][] = ["utama", "klinis", "penunjang", "admin"];
  const groups = order
    .map((group) => ({
      label: GROUP_LABEL[group],
      items: items.filter((item) => item.group === group).map(({ href, label, icon }) => ({ href, label, icon })),
    }))
    .filter((group) => group.items.length > 0);

  return (
    <AppShell
      groups={groups}
      userName={profile.full_name}
      roleLabel={ROLE_LABEL[profile.role]}
      hospitalName={hospital.name}
      logoutAction={logout}
    >
      {children}
    </AppShell>
  );
}
