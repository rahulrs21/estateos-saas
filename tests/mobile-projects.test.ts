import assert from "node:assert/strict";
import { test } from "node:test";
import {
  mobileDeveloperDetailSchema, mobileDeveloperListSchema, mobileProjectDetailSchema, mobileProjectListSchema, projectPlace,
  toMobileDeveloperDetail, toMobileDeveloperList, toMobileProjectDetail, toMobileProjectList, type ProjectRow,
} from "../src/modules/mobile/projects";

const company = "11111111111141118111111111111111";
const project: ProjectRow = {
  id: "22222222222242228222222222222222", projectName: " Marisol Yas Gardens ", projectCode: "PRJ-03",
  developerId: "33333333333343338333333333333333", developer: { name: "Aldar (Demo)" },
  community: "Yas Island", area: null, city: "Abu Dhabi", emirate: "ABU_DHABI", projectStatus: "ACTIVE", constructionStatus: "UNDER_CONSTRUCTION",
  startingPriceMinor: "125000000", currency: "AED", expectedHandoverDate: "2027-12-31", actualHandoverDate: null, totalUnits: 240,
  properties_on_project: [{ _count: 7 }],
};

test("GET /api/mobile/projects: dashed ids, place, starting price, handover and available units", () => {
  const list = mobileProjectListSchema.parse(toMobileProjectList({ companyId: company, page: 1, projects: [project], total: 10, hasNext: false }));
  assert.equal(list.companyId, "11111111-1111-4111-8111-111111111111");
  const [item] = list.projects;
  assert.equal(item!.id, "22222222-2222-4222-8222-222222222222");
  assert.equal(item!.name, "Marisol Yas Gardens");
  assert.deepEqual(item!.developer, { id: "33333333-3333-4333-8333-333333333333", name: "Aldar (Demo)" });
  assert.equal(item!.place, "Yas Island, Abu Dhabi");
  assert.equal(item!.startingPrice, "From AED 1,250,000");
  assert.deepEqual([item!.handoverDate, item!.handedOver, item!.totalUnits, item!.availableUnits], ["2027-12-31", false, 240, 7]);
  assert.equal(item!.constructionStatus, "UNDER_CONSTRUCTION");
});

test("a place never repeats itself, and a project with nothing set has none", () => {
  assert.equal(projectPlace({ community: null, area: null, city: "Dubai", emirate: "DUBAI" }), "Dubai");
  assert.equal(projectPlace({ community: null, area: null, city: null, emirate: null }), null);
});

test("GET /api/mobile/projects/[id]: units, and the location only as precise as the web presents it", () => {
  const detail = mobileProjectDetailSchema.parse(toMobileProjectDetail({
    companyId: company,
    project: { ...project, marketingDescription: "Waterfront townhouses", description: "internal", address: "Yas Island, Abu Dhabi", launchDate: "2025-03-01", actualHandoverDate: "2026-06-30" },
    location: { display: { mode: "APPROXIMATE", precision: "APPROXIMATE", latitude: 24.49, longitude: 54.6, radiusMeters: 800, placeId: null } },
    units: { properties: [{ id: "44444444444444448444444444444444", propertyReference: "DEMO-P-007", unitNumber: "C1-33", propertyType: "TOWNHOUSE", bedrooms: 3, building: { name: "Cluster C" }, inventoryStatus: "RESERVED" }], total: 31 },
  }));
  assert.equal(detail.project.description, "Waterfront townhouses");
  assert.deepEqual([detail.project.handoverDate, detail.project.handedOver], ["2026-06-30", true]);
  assert.deepEqual(detail.project.location, { latitude: 24.49, longitude: 54.6, approximate: true });
  assert.deepEqual(detail.units[0], { id: "44444444-4444-4444-8444-444444444444", reference: "DEMO-P-007", unitNumber: "C1-33", propertyType: "TOWNHOUSE", bedrooms: 3, building: "Cluster C", status: "RESERVED" });
  assert.equal(detail.unitsTotal, 31);
  const hidden = toMobileProjectDetail({ companyId: company, project, location: { display: null }, units: { properties: [], total: 0 } });
  assert.equal(hidden.project.location, null);
});

test("GET /api/mobile/developers and /[id]: project counts, contact details and the developer's projects", () => {
  const developer = { id: "33333333333343338333333333333333", name: "Aldar (Demo)", country: "UAE", website: "https://example.com", status: "ACTIVE", projects_on_developer: [{ _count: 2 }] };
  const list = mobileDeveloperListSchema.parse(toMobileDeveloperList({ companyId: company, page: 1, developers: [developer], total: 5, hasNext: false }));
  assert.deepEqual(list.developers[0], { id: "33333333-3333-4333-8333-333333333333", name: "Aldar (Demo)", country: "UAE", website: "https://example.com", projectCount: 2, active: true });
  const detail = mobileDeveloperDetailSchema.parse(toMobileDeveloperDetail({
    companyId: company, developer: { ...developer, description: "Master developer", email: "info@example.com", phone: "+971 2 000 0000", headOfficeAddress: " " },
    projects: { projects: [project], total: 2 },
  }));
  assert.deepEqual([detail.developer.email, detail.developer.phone, detail.developer.headOffice], ["info@example.com", "+971 2 000 0000", null]);
  assert.equal(detail.projects[0]!.name, "Marisol Yas Gardens");
  assert.equal(detail.projectsTotal, 2);
});
