import type { MeView, MobileCompany } from "@estateos/shared/mobile";
import { createContext, useContext, type ReactNode } from "react";

interface ActiveCompanyValue {
  company: MobileCompany;
  me: MeView;
}

const ActiveCompanyContext = createContext<ActiveCompanyValue | null>(null);

/** Set once the server has confirmed an active company; every company screen sits inside it. */
export function ActiveCompanyProvider({ value, children }: { value: ActiveCompanyValue; children: ReactNode }) {
  return <ActiveCompanyContext.Provider value={value}>{children}</ActiveCompanyContext.Provider>;
}

export function useActiveCompany(): ActiveCompanyValue {
  const value = useContext(ActiveCompanyContext);
  if (!value) throw new Error("useActiveCompany must be used inside the signed-in app.");
  return value;
}
