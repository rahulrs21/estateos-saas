import {
  mobileDeveloperDetailSchema,
  mobileDeveloperListSchema,
  mobileProjectDetailSchema,
  mobileProjectListSchema,
  type MobileDeveloperList,
  type MobileProjectList,
} from "@estateos/shared/mobile";
import { keepPreviousData, useInfiniteQuery, useQuery, useQueryClient } from "@tanstack/react-query";

import { useIdentity, useSession } from "@/auth/session";

import { inCompany, isLeadId, queryString } from "./leads";

/*
 * Projects and developers in the active company, read-only (GET /api/mobile/projects... and
 * /api/mobile/developers...). The web's inventory rules apply on the server. Keys start with the
 * company ID, so switching company drops them.
 */

export const projectKeys = {
  projects: (companyId: string, search: string) => [companyId, "projects", "list", search] as const,
  project: (companyId: string, projectId: string) => [companyId, "projects", "detail", projectId] as const,
  developers: (companyId: string, search: string) => [companyId, "developers", "list", search] as const,
  developer: (companyId: string, developerId: string) => [companyId, "developers", "detail", developerId] as const,
};

export const directoryPath = (resource: "projects" | "developers", search: string, page: number) =>
  `/api/mobile/${resource}?${queryString({ search: search.trim(), page })}`;

export const isRecordId = isLeadId;

export function useProjects(companyId: string, search: string) {
  const { api } = useSession();
  const { uid } = useIdentity();
  const queryClient = useQueryClient();
  return useInfiniteQuery({
    queryKey: projectKeys.projects(companyId, search.trim()),
    initialPageParam: 1,
    queryFn: async ({ pageParam, signal }) =>
      inCompany(await api.request(directoryPath("projects", search, pageParam), { schema: mobileProjectListSchema, signal }), companyId, queryClient, uid),
    getNextPageParam: (last: MobileProjectList) => (last.hasNext ? last.page + 1 : undefined),
    placeholderData: keepPreviousData,
  });
}

export function useProject(companyId: string, projectId: string) {
  const { api } = useSession();
  const { uid } = useIdentity();
  const queryClient = useQueryClient();
  return useQuery({
    queryKey: projectKeys.project(companyId, projectId),
    enabled: isRecordId(projectId),
    queryFn: async ({ signal }) =>
      inCompany(await api.request(`/api/mobile/projects/${projectId}`, { schema: mobileProjectDetailSchema, signal }), companyId, queryClient, uid),
  });
}

export function useDevelopers(companyId: string, search: string) {
  const { api } = useSession();
  const { uid } = useIdentity();
  const queryClient = useQueryClient();
  return useInfiniteQuery({
    queryKey: projectKeys.developers(companyId, search.trim()),
    initialPageParam: 1,
    queryFn: async ({ pageParam, signal }) =>
      inCompany(await api.request(directoryPath("developers", search, pageParam), { schema: mobileDeveloperListSchema, signal }), companyId, queryClient, uid),
    getNextPageParam: (last: MobileDeveloperList) => (last.hasNext ? last.page + 1 : undefined),
    placeholderData: keepPreviousData,
  });
}

export function useDeveloper(companyId: string, developerId: string) {
  const { api } = useSession();
  const { uid } = useIdentity();
  const queryClient = useQueryClient();
  return useQuery({
    queryKey: projectKeys.developer(companyId, developerId),
    enabled: isRecordId(developerId),
    queryFn: async ({ signal }) =>
      inCompany(await api.request(`/api/mobile/developers/${developerId}`, { schema: mobileDeveloperDetailSchema, signal }), companyId, queryClient, uid),
  });
}
