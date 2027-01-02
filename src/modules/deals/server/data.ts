import "server-only";

import * as sdk from "@dataconnect/admin-generated-deals";

/*
 * Database access for deals. Every operation is server-only (NO_ACCESS): it receives the company and person EstateOS
 * resolved from the verified session, and checks again in the database that they may open what they name.
 */
export { sdk };
export { asServer, isAdministrator, type Context } from "@/modules/communications/server/data";
