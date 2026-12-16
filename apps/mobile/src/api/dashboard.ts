import { mobileDashboardSchema, type MobileDashboard, type MobileDashboardRange } from "@estateos/shared/mobile";
import { keepPreviousData, useQuery, useQueryClient } from "@tanstack/react-query";

import { useIdentity, useSession } from "@/auth/session";

import { ApiError } from "./client";
import { sameCompany } from "./leads";

export const dashboardKeys = {
  all: (companyId: string) => [companyId, "dashboard"] as const,
  range: (companyId: string, range: MobileDashboardRange) => [companyId, "dashboard", range] as const,
};

/** The web dashboard's figures for one period (GET /api/mobile/dashboard), as the signed-in member. */
export function useDashboard(companyId: string, range: MobileDashboardRange) {
  const { api } = useSession();
  const { uid } = useIdentity();
  const queryClient = useQueryClient();
  return useQuery({
    queryKey: dashboardKeys.range(companyId, range),
    queryFn: async ({ signal }): Promise<MobileDashboard> => {
      const view = await api.request(`/api/mobile/dashboard?range=${range}`, { schema: mobileDashboardSchema, signal });
      if (!sameCompany(view.companyId, companyId)) {
        void queryClient.invalidateQueries({ queryKey: ["me", uid] });
        throw new ApiError(409, "COMPANY_CHANGED", "Your active company changed on another device. Reloading your workspace.");
      }
      return view;
    },
    placeholderData: keepPreviousData,
    staleTime: 60_000,
  });
}
