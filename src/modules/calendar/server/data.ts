import "server-only";

import * as sdk from "@dataconnect/admin-generated-calendar";

/*
 * Database access for the calendar. Every operation is server-only (NO_ACCESS): it receives the company and person
 * EstateOS resolved from the verified session, and checks again in the database that they are an active member.
 */
export { sdk };
export { asServer, isAdministrator, type Context } from "@/modules/communications/server/data";
