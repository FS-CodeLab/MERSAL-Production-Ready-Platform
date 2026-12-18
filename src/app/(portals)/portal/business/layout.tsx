import { requireRoles } from "@/lib/auth";
import { PortalShell } from "@/components/portal-shell";

export default async function BusinessLayout({ children }: { children: React.ReactNode }) {
  const session = await requireRoles(["business"]);
  return <PortalShell kind="portal" session={session}>{children}</PortalShell>;
}
