import type { ReactNode } from "react";

/**
 * Shared route transition for all authenticated portals.
 * Keeps navigation server-rendered and avoids adding a client animation dependency.
 */
export default function PortalsTemplate({ children }: { children: ReactNode }) {
  return <div className="mersal-route-enter">{children}</div>;
}
