import { requireRoles } from "@/lib/auth";
import { PortalShell } from "@/components/portal-shell";
export default async function AdminLayout({children}:{children:React.ReactNode}){const session=await requireRoles(["admin","employee"]);return <PortalShell kind="admin" session={session}>{children}</PortalShell>}
