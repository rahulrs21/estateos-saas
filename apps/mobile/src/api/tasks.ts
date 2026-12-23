import { mobileTasksSchema, type MobileTask, type MobileTasks } from "@estateos/shared/mobile";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { z } from "zod";

import { useIdentity, useSession } from "@/auth/session";
import { useToast } from "@/components/ui/toast";
import { SAVES } from "@/lib/haptics";

import { ApiError } from "./client";
import { isLeadId, sameCompany } from "./leads";

/** [companyId, "tasks", ...]: the list, and the counts derived from it (Home, the tab badge). */
export const taskKeys = {
  all: (companyId: string) => [companyId, "tasks"] as const,
  list: (companyId: string) => [companyId, "tasks", "list"] as const,
};

export function useTasks<T = MobileTasks>(companyId: string, select?: (data: MobileTasks) => T) {
  const { api } = useSession();
  const { uid } = useIdentity();
  const queryClient = useQueryClient();
  return useQuery({
    queryKey: taskKeys.list(companyId),
    queryFn: async ({ signal }) => {
      const view = await api.request("/api/mobile/tasks", { schema: mobileTasksSchema, signal });
      if (!sameCompany(view.companyId, companyId)) {
        void queryClient.invalidateQueries({ queryKey: ["me", uid] });
        throw new ApiError(409, "COMPANY_CHANGED", "Your active company changed on another device. Reloading your workspace.");
      }
      return view;
    },
    select,
  });
}

/** The request that completes a task: a lead follow-up through the lead's endpoint, a work task through its own (as on the web). */
export function completeTaskPath(task: Pick<MobileTask, "kind" | "id" | "leadId">) {
  if (!isLeadId(task.id)) return null;
  if (task.kind === "FOLLOW_UP") return task.leadId && isLeadId(task.leadId) ? `/api/leads/${task.leadId}/follow-ups/${task.id}/complete` : null;
  return `/api/tasks/work/${task.id}/complete`;
}

/** Completes a task at once; it comes back, with the reason, if the server refuses. */
export function useCompleteTask(companyId: string) {
  const { api } = useSession();
  const queryClient = useQueryClient();
  const toast = useToast();
  const key = taskKeys.list(companyId);
  return useMutation({
    meta: SAVES,
    mutationFn: (task: MobileTask) => {
      const path = completeTaskPath(task);
      if (!path) throw new ApiError(0, "INVALID_PATH", "This task is unavailable.");
      return api.request(path, { method: "POST", body: {}, schema: z.unknown(), organizationId: companyId });
    },
    onMutate: async task => {
      await queryClient.cancelQueries({ queryKey: key });
      const previous = queryClient.getQueryData<MobileTasks>(key);
      if (previous) queryClient.setQueryData<MobileTasks>(key, { ...previous, tasks: previous.tasks.filter(item => !(item.id === task.id && item.kind === task.kind)) });
      return { previous };
    },
    onError: (error, _task, context) => {
      if (context?.previous) queryClient.setQueryData(key, context.previous);
      toast(error instanceof ApiError ? error.message : "The task could not be completed. Try again.", "error");
    },
    onSuccess: (_data, task) => toast(task.kind === "FOLLOW_UP" ? "Follow-up completed" : "Task completed"),
    onSettled: () => Promise.all([
      queryClient.invalidateQueries({ queryKey: taskKeys.all(companyId) }),
      queryClient.invalidateQueries({ queryKey: [companyId, "leads"] }),
    ]),
  });
}
