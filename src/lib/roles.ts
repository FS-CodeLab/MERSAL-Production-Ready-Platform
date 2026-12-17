export type AppRole = "citizen" | "captain" | "business" | "employee" | "admin";

export function portalForRoles(roles: AppRole[]) {
  if (roles.includes("admin") || roles.includes("employee")) return "/admin";
  if (roles.includes("captain") && !roles.includes("business")) return "/portal/captain";
  if (roles.includes("business") && !roles.includes("captain")) return "/portal/business";
  if (roles.includes("captain") || roles.includes("business")) return "/portal";
  if (roles.includes("citizen")) return "/customer";
  return "/unauthorized";
}
