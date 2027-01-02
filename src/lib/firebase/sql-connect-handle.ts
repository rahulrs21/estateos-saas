import "server-only";

import * as exampleSdk from "@dataconnect/admin-generated";
import * as calendarSdk from "@dataconnect/admin-generated-calendar";
import * as dealsSdk from "@dataconnect/admin-generated-deals";
import * as integrationsSdk from "@dataconnect/admin-generated-integrations";
import * as messagingSdk from "@dataconnect/admin-generated-messaging";
import { getDataConnect, type DataConnect } from "firebase-admin/data-connect";
import { getFirebaseAdminApp, getFirebaseAdminCalendarApp, getFirebaseAdminDealsApp, getFirebaseAdminIntegrationsApp, getFirebaseAdminMessagingApp } from "./admin";
import { operationNames, routedDataConnect } from "./connector-routing.mjs";

/** The operations the "messaging" connector holds (inbox, WhatsApp, email, calls). */
const MESSAGING_OPERATIONS = operationNames(messagingSdk as unknown as Record<string, unknown>);
/** The operations the "integrations" connector holds (API keys, the public API, outgoing webhooks). */
const INTEGRATIONS_OPERATIONS = operationNames(integrationsSdk as unknown as Record<string, unknown>);
/** The operations the "deals" connector holds (deals and their history). */
const DEALS_OPERATIONS = operationNames(dealsSdk as unknown as Record<string, unknown>);
/** The operations the "calendar" connector holds (the calendar, working hours, busy time, moving viewings and reminders). */
const CALENDAR_OPERATIONS = operationNames(calendarSdk as unknown as Record<string, unknown>);

/**
 * The server's SQL Connect handle: operations of the "messaging", "integrations", "deals" and "calendar" connectors run there, everything else on "example"
 * (src/lib/firebase/connector-routing.mjs). Every server module uses this one handle, so callers never choose a
 * connector themselves.
 */
export function sqlConnectHandle(): DataConnect {
  const example = getDataConnect(exampleSdk.connectorConfig, getFirebaseAdminApp());
  const messaging = getDataConnect(messagingSdk.connectorConfig, getFirebaseAdminMessagingApp());
  const integrations = getDataConnect(integrationsSdk.connectorConfig, getFirebaseAdminIntegrationsApp());
  const deals = getDataConnect(dealsSdk.connectorConfig, getFirebaseAdminDealsApp());
  const calendar = getDataConnect(calendarSdk.connectorConfig, getFirebaseAdminCalendarApp());
  return routedDataConnect(example, [{names: MESSAGING_OPERATIONS, dc: messaging}, {names: INTEGRATIONS_OPERATIONS, dc: integrations}, {names: DEALS_OPERATIONS, dc: deals}, {names: CALENDAR_OPERATIONS, dc: calendar}]);
}
