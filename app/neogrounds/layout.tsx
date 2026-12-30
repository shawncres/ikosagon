import type { ReactNode } from "react";
import "./neogrounds.css";

export default function NeogroundsLayout({ children }: { children: ReactNode }) {
  return <div className="ng-root">{children}</div>;
}
