import "server-only";

import { getDeveloperDetailData, getDeveloperListData, getInventoryWorkspace } from "@/modules/inventory/server/views";
import { getInventoryRecordRequired, listInventory } from "@/modules/inventory/server/service";
import { presentMapLocation } from "@/modules/maps/geo";
import { validateInput } from "@/modules/organizations/server/validation";

import {
  mobileDirectoryQuerySchema, PROJECTS_PAGE_SIZE, toMobileDeveloperDetail, toMobileDeveloperList, toMobileProjectDetail, toMobileProjectList,
  type DeveloperDetailRow, type DeveloperRow, type ProjectDetailRow, type ProjectRow, type UnitRow,
} from "../projects";

type Page<T> = { total: number; hasNext: boolean } & T;

/** GET /api/mobile/projects: one page of projects, through the web's inventory read (its tenant scope and role rules). */
export async function mobileProjectList(input: unknown) {
  const query = validateInput(mobileDirectoryQuerySchema, input);
  const { company } = await getInventoryWorkspace();
  const result = await listInventory("projects", {
    search: query.search || undefined, limit: PROJECTS_PAGE_SIZE, offset: (query.page - 1) * PROJECTS_PAGE_SIZE,
  }) as unknown as Page<{ projects: ProjectRow[] }>;
  return toMobileProjectList({ companyId: company.id, page: query.page, projects: result.projects, total: result.total, hasNext: result.hasNext });
}

/**
 * GET /api/mobile/projects/[id]: the project and its first units, as the web's project page reads them.
 * The location goes through presentMapLocation, so the exact point is only revealed to members who
 * can edit the project (the web's rule); the raw coordinates never leave the server otherwise.
 */
export async function mobileProjectDetail(id: string) {
  const { company, canManage } = await getInventoryWorkspace();
  const project = await getInventoryRecordRequired("projects", { id }) as ProjectDetailRow & Parameters<typeof presentMapLocation>[0];
  // The single-project read carries no availability count, so it is counted with a one-row read
  // through the same property path (an agent's count covers the units assigned to them).
  const [units, available] = await Promise.all([
    listInventory("properties", { projectId: project.id, limit: PROJECTS_PAGE_SIZE, offset: 0 }) as unknown as Promise<Page<{ properties: UnitRow[] }>>,
    listInventory("properties", { projectId: project.id, inventoryStatus: "AVAILABLE", limit: 1, offset: 0 }) as unknown as Promise<Page<object>>,
  ]);
  const location = presentMapLocation(project, { revealExact: canManage });
  return toMobileProjectDetail({
    companyId: company.id, project: { ...project, properties_on_project: [{ _count: available.total }] }, location,
    units: { properties: units.properties, total: units.total },
  });
}

/** GET /api/mobile/developers: one page of developers (the web's read). */
export async function mobileDeveloperList(input: unknown) {
  const query = validateInput(mobileDirectoryQuerySchema, input);
  const data = await getDeveloperListData({ search: query.search || undefined, page: query.page }) as Awaited<ReturnType<typeof getDeveloperListData>> & Page<{ developers: DeveloperRow[] }>;
  return toMobileDeveloperList({ companyId: data.company.id, page: query.page, developers: data.developers, total: data.total, hasNext: data.hasNext });
}

/** GET /api/mobile/developers/[id]: a developer and its projects (the web's developer page read). */
export async function mobileDeveloperDetail(id: string) {
  const data = await getDeveloperDetailData(id);
  return toMobileDeveloperDetail({
    companyId: data.company.id,
    developer: data.developer as unknown as DeveloperDetailRow,
    projects: { projects: data.projects.projects as unknown as ProjectRow[], total: data.projects.total },
  });
}
