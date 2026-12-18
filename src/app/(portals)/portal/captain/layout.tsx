import { requireRoles } from "@/lib/auth";
import { PortalShell } from "@/components/portal-shell";

export default async function CaptainLayout({ children }: { children: React.ReactNode }) {
  const session = await requireRoles(["captain"]);
  return <PortalShell kind="portal" session={session}>{children}</PortalShell>;
}
