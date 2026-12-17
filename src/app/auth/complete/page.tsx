import {redirect} from "next/navigation";import {getSessionContext,portalForRoles} from "@/lib/auth";
export default async function AuthCompletePage(){const session=await getSessionContext();if(!session)redirect("/login");redirect(portalForRoles(session.roles));}
