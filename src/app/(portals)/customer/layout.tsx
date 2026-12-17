import { requireRoles } from "@/lib/auth";
import { PortalShell } from "@/components/portal-shell";
export default async function CustomerLayout({children}:{children:React.ReactNode}){const session=await requireRoles(["citizen"]);return <PortalShell kind="customer" session={session}>{children}</PortalShell>}
