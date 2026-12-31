import { ConnectorConfig, DataConnect, OperationOptions, ExecuteOperationResponse } from 'firebase-admin/data-connect';

export const connectorConfig: ConnectorConfig;

export type TimestampString = string;
export type UUIDString = string;
export type Int64String = string;
export type DateString = string;

export enum AdPlatform {
  GOOGLE = "GOOGLE",
  TIKTOK = "TIKTOK",
}
export enum AdPlatformAccountStatus {
  CONNECTED = "CONNECTED",
  NEEDS_RECONNECT = "NEEDS_RECONNECT",
}
export enum ChannelConnectionStatus {
  NOT_CONFIGURED = "NOT_CONFIGURED",
  CONFIGURED = "CONFIGURED",
  VERIFIED = "VERIFIED",
  DISABLED = "DISABLED",
  ERROR = "ERROR",
}
export enum ChannelProvider {
  WHATSAPP_CLOUD = "WHATSAPP_CLOUD",
  GMAIL = "GMAIL",
  MICROSOFT_365 = "MICROSOFT_365",
  WEBSITE_FORM = "WEBSITE_FORM",
  INTERNAL = "INTERNAL",
  DEVELOPMENT_SIMULATOR = "DEVELOPMENT_SIMULATOR",
  GUPSHUP = "GUPSHUP",
}
export enum CommunicationConnectionStatus {
  NOT_CONFIGURED = "NOT_CONFIGURED",
  CONFIGURED = "CONFIGURED",
  VERIFIED = "VERIFIED",
  DISABLED = "DISABLED",
  ERROR = "ERROR",
}
export enum MailchimpConnectionStatus {
  CHOOSE_AUDIENCE = "CHOOSE_AUDIENCE",
  ACTIVE = "ACTIVE",
  NEEDS_RECONNECT = "NEEDS_RECONNECT",
}
export enum MarketingConsentStatus {
  GIVEN = "GIVEN",
  WITHDRAWN = "WITHDRAWN",
}
export enum MembershipRole {
  OWNER = "OWNER",
  ADMIN = "ADMIN",
  MANAGER = "MANAGER",
  AGENT = "AGENT",
}
export enum MetaAdAccountStatus {
  CONNECTED = "CONNECTED",
  NEEDS_RECONNECT = "NEEDS_RECONNECT",
}
export enum MetaLeadConnectionStatus {
  ACTIVE = "ACTIVE",
  NEEDS_RECONNECT = "NEEDS_RECONNECT",
}
export enum PortalConnectionStatus {
  NOT_CONFIGURED = "NOT_CONFIGURED",
  PENDING_APPROVAL = "PENDING_APPROVAL",
  CONNECTED = "CONNECTED",
  ERROR = "ERROR",
  DISABLED = "DISABLED",
}
export enum PortalProvider {
  PROPERTY_FINDER = "PROPERTY_FINDER",
  BAYUT = "BAYUT",
  DUBIZZLE = "DUBIZZLE",
}
export enum TransactionType {
  BUY = "BUY",
  RENT = "RENT",
  INVEST = "INVEST",
}
export enum WebhookDeliveryStatus {
  PENDING = "PENDING",
  SENDING = "SENDING",
  DELIVERED = "DELIVERED",
  FAILED = "FAILED",
}
export enum WebhookEndpointStatus {
  ACTIVE = "ACTIVE",
  OFF = "OFF",
}

export interface ActiveMailchimpConnectionsData {
  connections: ({
    organizationId: UUIDString;
  } & MailchimpConnection_Key)[];
}

export interface ActiveMailchimpConnectionsVariables {
  now: TimestampString;
  limit: number;
}

export interface Activity_Key {
  organizationId: UUIDString;
  id: UUIDString;
  __typename?: 'Activity_Key';
}

export interface AdPlatformAccount_Key {
  organizationId: UUIDString;
  id: UUIDString;
  __typename?: 'AdPlatformAccount_Key';
}

export interface AgentAvailability_Key {
  organizationId: UUIDString;
  membershipId: UUIDString;
  __typename?: 'AgentAvailability_Key';
}

export interface AgentCommissionDefault_Key {
  organizationId: UUIDString;
  membershipId: UUIDString;
  __typename?: 'AgentCommissionDefault_Key';
}

export interface AgreedMailchimpAddressesData {
  contacts: ({
    id: UUIDString;
    normalizedEmail?: string | null;
    marketingConsentEmail?: string | null;
    marketingConsentAt?: TimestampString | null;
  })[];
}

export interface AgreedMailchimpAddressesVariables {
  organizationId: UUIDString;
  emails: string[];
}

export interface AiBrandProfile_Key {
  organizationId: UUIDString;
  __typename?: 'AiBrandProfile_Key';
}

export interface AiCallJob_Key {
  organizationId: UUIDString;
  id: UUIDString;
  __typename?: 'AiCallJob_Key';
}

export interface AiCallSettings_Key {
  organizationId: UUIDString;
  __typename?: 'AiCallSettings_Key';
}

export interface AiCallTestCall_Key {
  organizationId: UUIDString;
  id: UUIDString;
  __typename?: 'AiCallTestCall_Key';
}

export interface AiContentDraft_Key {
  organizationId: UUIDString;
  id: UUIDString;
  __typename?: 'AiContentDraft_Key';
}

export interface AiContentTemplate_Key {
  organizationId: UUIDString;
  id: UUIDString;
  __typename?: 'AiContentTemplate_Key';
}

export interface AiContentVersion_Key {
  organizationId: UUIDString;
  id: UUIDString;
  __typename?: 'AiContentVersion_Key';
}

export interface AiConversation_Key {
  organizationId: UUIDString;
  id: UUIDString;
  __typename?: 'AiConversation_Key';
}

export interface AiMessage_Key {
  organizationId: UUIDString;
  id: UUIDString;
  __typename?: 'AiMessage_Key';
}

export interface AiSalesInsight_Key {
  organizationId: UUIDString;
  id: UUIDString;
  __typename?: 'AiSalesInsight_Key';
}

export interface AiToolExecution_Key {
  organizationId: UUIDString;
  id: UUIDString;
  __typename?: 'AiToolExecution_Key';
}

export interface AiUsageCounter_Key {
  organizationId: UUIDString;
  periodKey: string;
  subjectKey: string;
  __typename?: 'AiUsageCounter_Key';
}

export interface AiUsageRecord_Key {
  organizationId: UUIDString;
  id: UUIDString;
  __typename?: 'AiUsageRecord_Key';
}

export interface ApiContactsData {
  contacts?: unknown[] | null;
}

export interface ApiContactsVariables {
  organizationId: UUIDString;
  actorUid: string;
  contactId?: UUIDString | null;
  email?: string | null;
  phone?: string | null;
  beforeAt?: TimestampString | null;
  beforeId?: UUIDString | null;
  limit: number;
}

export interface ApiDealsData {
  deals?: unknown[] | null;
}

export interface ApiDealsVariables {
  organizationId: UUIDString;
  actorUid: string;
  dealId?: UUIDString | null;
  status?: string | null;
  type?: string | null;
  beforeAt?: TimestampString | null;
  beforeId?: UUIDString | null;
  limit: number;
}

export interface ApiIdempotencyKey_Key {
  organizationId: UUIDString;
  id: UUIDString;
  __typename?: 'ApiIdempotencyKey_Key';
}

export interface ApiKeyByHashData {
  key?: {
    organizationId: UUIDString;
    id: UUIDString;
    name: string;
    scopes: string[];
    expiresAt?: TimestampString | null;
    revokedAt?: TimestampString | null;
    lastUsedAt?: TimestampString | null;
    createdByUid: string;
    organization: {
      name: string;
    };
  } & ApiKey_Key;
}

export interface ApiKeyByHashVariables {
  keyHash: string;
}

export interface ApiKeyCreatorData {
  membership?: {
    id: UUIDString;
    role: MembershipRole;
  };
}

export interface ApiKeyCreatorVariables {
  organizationId: UUIDString;
  uid: string;
}

export interface ApiKey_Key {
  organizationId: UUIDString;
  id: UUIDString;
  __typename?: 'ApiKey_Key';
}

export interface ApiLeadSourceData {
  source?: {
    id: UUIDString;
  };
}

export interface ApiLeadSourceVariables {
  organizationId: UUIDString;
}

export interface ApiLeadsData {
  leads?: unknown[] | null;
}

export interface ApiLeadsVariables {
  organizationId: UUIDString;
  actorUid: string;
  leadId?: UUIDString | null;
  email?: string | null;
  phone?: string | null;
  status?: string | null;
  beforeAt?: TimestampString | null;
  beforeId?: UUIDString | null;
  limit: number;
}

export interface ApiListingsData {
  listings?: unknown[] | null;
}

export interface ApiListingsVariables {
  organizationId: UUIDString;
  actorUid: string;
  listingId?: UUIDString | null;
  status?: string | null;
  beforeAt?: TimestampString | null;
  beforeId?: UUIDString | null;
  limit: number;
}

export interface ApiViewingsData {
  viewings?: unknown[] | null;
}

export interface ApiViewingsVariables {
  organizationId: UUIDString;
  actorUid: string;
  viewingId?: UUIDString | null;
  status?: string | null;
  limit: number;
}

export interface ApplyFormMarketingConsentsData {
  given?: number | null;
}

export interface ApplyFormMarketingConsentsVariables {
  limit: number;
}

export interface AuditLog_Key {
  organizationId: UUIDString;
  id: UUIDString;
  __typename?: 'AuditLog_Key';
}

export interface AutomationApproval_Key {
  organizationId: UUIDString;
  id: UUIDString;
  __typename?: 'AutomationApproval_Key';
}

export interface AutomationEvent_Key {
  organizationId: UUIDString;
  id: UUIDString;
  __typename?: 'AutomationEvent_Key';
}

export interface AutomationExecutionStep_Key {
  organizationId: UUIDString;
  id: UUIDString;
  __typename?: 'AutomationExecutionStep_Key';
}

export interface AutomationExecution_Key {
  organizationId: UUIDString;
  id: UUIDString;
  __typename?: 'AutomationExecution_Key';
}

export interface AutomationOrgState_Key {
  organizationId: UUIDString;
  __typename?: 'AutomationOrgState_Key';
}

export interface AutomationWorkflowVersion_Key {
  organizationId: UUIDString;
  id: UUIDString;
  __typename?: 'AutomationWorkflowVersion_Key';
}

export interface AutomationWorkflow_Key {
  organizationId: UUIDString;
  id: UUIDString;
  __typename?: 'AutomationWorkflow_Key';
}

export interface Branch_Key {
  organizationId: UUIDString;
  id: UUIDString;
  __typename?: 'Branch_Key';
}

export interface Building_Key {
  organizationId: UUIDString;
  id: UUIDString;
  __typename?: 'Building_Key';
}

export interface CalendarBlock_Key {
  organizationId: UUIDString;
  id: UUIDString;
  __typename?: 'CalendarBlock_Key';
}

export interface CallAiSuggestion_Key {
  organizationId: UUIDString;
  id: UUIDString;
  __typename?: 'CallAiSuggestion_Key';
}

export interface CallAiSummary_Key {
  organizationId: UUIDString;
  id: UUIDString;
  __typename?: 'CallAiSummary_Key';
}

export interface CallConsentEvidence_Key {
  organizationId: UUIDString;
  id: UUIDString;
  __typename?: 'CallConsentEvidence_Key';
}

export interface CallProviderEvent_Key {
  organizationId: UUIDString;
  id: UUIDString;
  __typename?: 'CallProviderEvent_Key';
}

export interface CallRecord_Key {
  organizationId: UUIDString;
  id: UUIDString;
  __typename?: 'CallRecord_Key';
}

export interface CallRecording_Key {
  organizationId: UUIDString;
  id: UUIDString;
  __typename?: 'CallRecording_Key';
}

export interface CallTranscript_Key {
  organizationId: UUIDString;
  id: UUIDString;
  __typename?: 'CallTranscript_Key';
}

export interface CampaignSpend_Key {
  organizationId: UUIDString;
  id: UUIDString;
  __typename?: 'CampaignSpend_Key';
}

export interface Campaign_Key {
  organizationId: UUIDString;
  id: UUIDString;
  __typename?: 'Campaign_Key';
}

export interface CaptureApiLeadData {
  advanceCursor?: DistributionCursor_Key | null;
  contact: Contact_Key;
  lead: Lead_Key;
  idempotency: ApiIdempotencyKey_Key;
  assignment: LeadAssignmentHistory_Key;
  activity: Activity_Key;
  noteActivity: Activity_Key;
  audit: AuditLog_Key;
  assignedNotification: InAppNotification_Key;
  unassignedNotification: InAppNotification_Key;
  leadCreatedEvent: AutomationEvent_Key;
  leadAssignedEvent: AutomationEvent_Key;
  attribution: LeadAttribution_Key;
}

export interface CaptureApiLeadVariables {
  organizationId: UUIDString;
  apiKeyId: UUIDString;
  sourceId: UUIDString;
  sourceLabel: string;
  fullName: string;
  email?: string | null;
  phone?: string | null;
  normalizedEmail?: string | null;
  normalizedPhone?: string | null;
  contactId?: UUIDString | null;
  hasExistingContact: boolean;
  propertyInterest?: string | null;
  preferredLocation?: string | null;
  propertyType?: string | null;
  transactionType?: TransactionType | null;
  budgetMin?: number | null;
  budgetMax?: number | null;
  currency: string;
  bedroomPreference?: string | null;
  note?: string | null;
  hasNote: boolean;
  assignedMembershipId?: UUIDString | null;
  distributionRuleId?: UUIDString | null;
  expectedCursorVersion?: number | null;
  hasAutoAssignment: boolean;
  hasDistributionAttempt: boolean;
  platform: string;
  utmSource?: string | null;
  utmMedium?: string | null;
  utmCampaign?: string | null;
  utmContent?: string | null;
  utmTerm?: string | null;
  campaignKey?: string | null;
  hasIdempotencyKey: boolean;
  idempotencyKeyHash?: string;
  requestHash?: string;
}

export interface ChannelConnection_Key {
  organizationId: UUIDString;
  id: UUIDString;
  __typename?: 'ChannelConnection_Key';
}

export interface ChannelCredential_Key {
  organizationId: UUIDString;
  channelConnectionId: UUIDString;
  __typename?: 'ChannelCredential_Key';
}

export interface ChooseMailchimpAudienceData {
  mailchimpMember_deleteMany: number;
  mailchimpConnection_update?: MailchimpConnection_Key | null;
  auditLog_insert: AuditLog_Key;
}

export interface ChooseMailchimpAudienceVariables {
  organizationId: UUIDString;
  actorUid: string;
  accountId: string;
  audienceId: string;
  audienceName: string;
  webhookId?: string | null;
  webhookKeyHash?: string | null;
  webhookSecretCiphertext?: string | null;
  webhookSecretKeyId?: string | null;
}

export interface ClaimMailchimpSyncData {
  claimed?: MailchimpConnection_Key | null;
}

export interface ClaimMailchimpSyncVariables {
  organizationId: UUIDString;
  now: TimestampString;
  leaseUntil: TimestampString;
}

export interface ClaimWebhookDeliveryData {
  claimed?: WebhookDelivery_Key | null;
}

export interface ClaimWebhookDeliveryVariables {
  organizationId: UUIDString;
  id: UUIDString;
  expectedAttempts: number;
  now: TimestampString;
  leaseUntil: TimestampString;
}

export interface CommissionSettings_Key {
  organizationId: UUIDString;
  __typename?: 'CommissionSettings_Key';
}

export interface CommunicationMeetingAttendee_Key {
  organizationId: UUIDString;
  id: UUIDString;
  __typename?: 'CommunicationMeetingAttendee_Key';
}

export interface CommunicationMeeting_Key {
  organizationId: UUIDString;
  id: UUIDString;
  __typename?: 'CommunicationMeeting_Key';
}

export interface CommunicationPhoneLine_Key {
  organizationId: UUIDString;
  id: UUIDString;
  __typename?: 'CommunicationPhoneLine_Key';
}

export interface CommunicationProviderConnection_Key {
  organizationId: UUIDString;
  id: UUIDString;
  __typename?: 'CommunicationProviderConnection_Key';
}

export interface CommunicationSettings_Key {
  organizationId: UUIDString;
  __typename?: 'CommunicationSettings_Key';
}

export interface CommunicationSimulationRecord_Key {
  organizationId: UUIDString;
  id: UUIDString;
  __typename?: 'CommunicationSimulationRecord_Key';
}

export interface CommunicationSuppression_Key {
  organizationId: UUIDString;
  id: UUIDString;
  __typename?: 'CommunicationSuppression_Key';
}

export interface ContactMarketingData {
  contact?: {
    normalizedEmail?: string | null;
    marketingConsent?: MarketingConsentStatus | null;
    marketingConsentAt?: TimestampString | null;
    marketingConsentEmail?: string | null;
    marketingConsentSource?: string | null;
    marketingConsentNote?: string | null;
    marketingConsentBy?: {
      displayName: string;
    };
  };
  member?: {
    email?: string | null;
    state?: string | null;
    errorCode?: string | null;
    errorDetail?: string | null;
  };
  connection?: {
    status: MailchimpConnectionStatus;
    audienceName?: string | null;
  };
  formTicks: ({
    submittedAt: TimestampString;
    marketingEmail?: string | null;
    marketingPendingSince?: TimestampString | null;
    form: {
      name: string;
    };
  })[];
}

export interface ContactMarketingVariables {
  organizationId: UUIDString;
  contactId: UUIDString;
}

export interface Contact_Key {
  organizationId: UUIDString;
  id: UUIDString;
  __typename?: 'Contact_Key';
}

export interface CreateApiKeyData {
  apiKey_insert: ApiKey_Key;
  auditLog_insert: AuditLog_Key;
}

export interface CreateApiKeyVariables {
  organizationId: UUIDString;
  id: UUIDString;
  actorUid: string;
  name: string;
  prefix: string;
  keyHash: string;
  scopes: string[];
  expiresAt?: TimestampString | null;
}

export interface CreateWebhookEndpointData {
  webhookEndpoint_insert: WebhookEndpoint_Key;
  auditLog_insert: AuditLog_Key;
}

export interface CreateWebhookEndpointVariables {
  organizationId: UUIDString;
  id: UUIDString;
  actorUid: string;
  apiKeyId?: UUIDString | null;
  name: string;
  url: string;
  events: string[];
  secretCiphertext: string;
  secretKeyId: string;
  host: string;
}

export interface DealChecklistMark_Key {
  organizationId: UUIDString;
  id: UUIDString;
  __typename?: 'DealChecklistMark_Key';
}

export interface DealDocument_Key {
  organizationId: UUIDString;
  id: UUIDString;
  __typename?: 'DealDocument_Key';
}

export interface DealEvent_Key {
  organizationId: UUIDString;
  id: UUIDString;
  __typename?: 'DealEvent_Key';
}

export interface DealFee_Key {
  organizationId: UUIDString;
  id: UUIDString;
  __typename?: 'DealFee_Key';
}

export interface DealParty_Key {
  organizationId: UUIDString;
  id: UUIDString;
  __typename?: 'DealParty_Key';
}

export interface DealShare_Key {
  organizationId: UUIDString;
  id: UUIDString;
  __typename?: 'DealShare_Key';
}

export interface Deal_Key {
  organizationId: UUIDString;
  id: UUIDString;
  __typename?: 'Deal_Key';
}

export interface DeleteWebhookEndpointData {
  webhookEndpoint_delete?: WebhookEndpoint_Key | null;
  auditLog_insert: AuditLog_Key;
}

export interface DeleteWebhookEndpointVariables {
  organizationId: UUIDString;
  id: UUIDString;
  actorUid: string;
  apiKeyId?: UUIDString | null;
}

export interface DemoFixtureRecord_Key {
  organizationId: UUIDString;
  fixtureKey: string;
  __typename?: 'DemoFixtureRecord_Key';
}

export interface Developer_Key {
  organizationId: UUIDString;
  id: UUIDString;
  __typename?: 'Developer_Key';
}

export interface DisconnectMailchimpData {
  mailchimpMember_deleteMany: number;
  mailchimpConnection_delete?: MailchimpConnection_Key | null;
  auditLog_insert: AuditLog_Key;
}

export interface DisconnectMailchimpVariables {
  organizationId: UUIDString;
  actorUid: string;
}

export interface DistributionCursor_Key {
  organizationId: UUIDString;
  ruleId: UUIDString;
  __typename?: 'DistributionCursor_Key';
}

export interface DueMailchimpContactsData {
  contacts?: unknown[] | null;
}

export interface DueMailchimpContactsVariables {
  organizationId: UUIDString;
  limit: number;
}

export interface DueWebhookDeliveriesData {
  deliveries: ({
    organizationId: UUIDString;
    id: UUIDString;
    endpointId: UUIDString;
    attempts: number;
  } & WebhookDelivery_Key)[];
}

export interface DueWebhookDeliveriesVariables {
  now: TimestampString;
  limit: number;
}

export interface FeedGenerationJob_Key {
  organizationId: UUIDString;
  id: UUIDString;
  __typename?: 'FeedGenerationJob_Key';
}

export interface FindApiIdempotencyKeyData {
  request?: {
    requestHash: string;
    leadId: UUIDString;
  };
}

export interface FindApiIdempotencyKeyVariables {
  organizationId: UUIDString;
  apiKeyId: UUIDString;
  keyHash: string;
}

export interface FinishWebhookDeliveryData {
  finished?: WebhookDelivery_Key | null;
}

export interface FinishWebhookDeliveryVariables {
  organizationId: UUIDString;
  id: UUIDString;
  attempt: number;
  status: WebhookDeliveryStatus;
  responseStatus?: number | null;
  errorCode?: string | null;
  nextAttemptAt: TimestampString;
  deliveredAt?: TimestampString | null;
}

export interface FloorPlan_Key {
  organizationId: UUIDString;
  id: UUIDString;
  __typename?: 'FloorPlan_Key';
}

export interface InAppNotification_Key {
  organizationId: UUIDString;
  id: UUIDString;
  __typename?: 'InAppNotification_Key';
}

export interface InboxAiInsight_Key {
  organizationId: UUIDString;
  id: UUIDString;
  __typename?: 'InboxAiInsight_Key';
}

export interface InboxAssignmentHistory_Key {
  organizationId: UUIDString;
  id: UUIDString;
  __typename?: 'InboxAssignmentHistory_Key';
}

export interface InboxAttachment_Key {
  organizationId: UUIDString;
  id: UUIDString;
  __typename?: 'InboxAttachment_Key';
}

export interface InboxConversation_Key {
  organizationId: UUIDString;
  id: UUIDString;
  __typename?: 'InboxConversation_Key';
}

export interface InboxEmailOptOut_Key {
  organizationId: UUIDString;
  id: UUIDString;
  __typename?: 'InboxEmailOptOut_Key';
}

export interface InboxEvent_Key {
  organizationId: UUIDString;
  id: UUIDString;
  __typename?: 'InboxEvent_Key';
}

export interface InboxMailboxAccount_Key {
  organizationId: UUIDString;
  id: UUIDString;
  __typename?: 'InboxMailboxAccount_Key';
}

export interface InboxMessage_Key {
  organizationId: UUIDString;
  id: UUIDString;
  __typename?: 'InboxMessage_Key';
}

export interface InboxNote_Key {
  organizationId: UUIDString;
  id: UUIDString;
  __typename?: 'InboxNote_Key';
}

export interface InboxSettings_Key {
  organizationId: UUIDString;
  __typename?: 'InboxSettings_Key';
}

export interface IntegrationsOverviewData {
  actor?: {
    role: MembershipRole;
  };
  channels: ({
    provider: ChannelProvider;
    connectionStatus: ChannelConnectionStatus;
    lastEventAt?: TimestampString | null;
    ownerMembershipId?: UUIDString | null;
  })[];
  metaPages: ({
    status: MetaLeadConnectionStatus;
    lastLeadAt?: TimestampString | null;
    lastErrorCode?: string | null;
  })[];
  metaAdAccounts: ({
    status: MetaAdAccountStatus;
    lastSyncedAt?: TimestampString | null;
    lastErrorCode?: string | null;
  })[];
  adPlatformAccounts: ({
    platform: AdPlatform;
    status: AdPlatformAccountStatus;
    lastSyncedAt?: TimestampString | null;
    lastErrorCode?: string | null;
  })[];
  callProviders: ({
    connectionStatus: CommunicationConnectionStatus;
    lastWebhookAt?: TimestampString | null;
  })[];
  portals: ({
    provider: PortalProvider;
    status: PortalConnectionStatus;
  })[];
  apiKeys: ({
    id: UUIDString;
    name: string;
    prefix: string;
    scopes: string[];
    expiresAt?: TimestampString | null;
    lastUsedAt?: TimestampString | null;
    revokedAt?: TimestampString | null;
    createdAt: TimestampString;
    createdByUid: string;
    createdBy: {
      displayName: string;
    };
  })[];
  webhooks: ({
    id: UUIDString;
    name: string;
    url: string;
    events: string[];
    status: WebhookEndpointStatus;
    offReason?: string | null;
    lastDeliveredAt?: TimestampString | null;
    failingSince?: TimestampString | null;
    lastErrorCode?: string | null;
    createdAt: TimestampString;
    createdByUid: string;
    createdBy: {
      displayName: string;
    };
    apiKey?: {
      id: UUIDString;
      name: string;
    };
  })[];
  mailchimp?: {
    status: MailchimpConnectionStatus;
    audienceName?: string | null;
    lastSyncedAt?: TimestampString | null;
    lastErrorCode?: string | null;
  };
  administrators: ({
    userProfileUid?: string | null;
  })[];
}

export interface IntegrationsOverviewVariables {
  organizationId: UUIDString;
  actorUid: string;
}

export interface InventoryAmenity_Key {
  organizationId: UUIDString;
  id: UUIDString;
  __typename?: 'InventoryAmenity_Key';
}

export interface InventoryMedia_Key {
  organizationId: UUIDString;
  id: UUIDString;
  __typename?: 'InventoryMedia_Key';
}

export interface Invitation_Key {
  organizationId: UUIDString;
  id: UUIDString;
  __typename?: 'Invitation_Key';
}

export interface LeadAssignmentHistory_Key {
  organizationId: UUIDString;
  id: UUIDString;
  __typename?: 'LeadAssignmentHistory_Key';
}

export interface LeadAttribution_Key {
  organizationId: UUIDString;
  id: UUIDString;
  __typename?: 'LeadAttribution_Key';
}

export interface LeadCaptureForm_Key {
  organizationId: UUIDString;
  id: UUIDString;
  __typename?: 'LeadCaptureForm_Key';
}

export interface LeadCaptureRateWindow_Key {
  organizationId: UUIDString;
  id: UUIDString;
  __typename?: 'LeadCaptureRateWindow_Key';
}

export interface LeadCaptureSubmission_Key {
  organizationId: UUIDString;
  id: UUIDString;
  __typename?: 'LeadCaptureSubmission_Key';
}

export interface LeadDistributionRule_Key {
  organizationId: UUIDString;
  id: UUIDString;
  __typename?: 'LeadDistributionRule_Key';
}

export interface LeadFollowUp_Key {
  organizationId: UUIDString;
  id: UUIDString;
  __typename?: 'LeadFollowUp_Key';
}

export interface LeadPriorityReview_Key {
  organizationId: UUIDString;
  id: UUIDString;
  __typename?: 'LeadPriorityReview_Key';
}

export interface LeadPropertyInterest_Key {
  organizationId: UUIDString;
  id: UUIDString;
  __typename?: 'LeadPropertyInterest_Key';
}

export interface LeadPropertyViewing_Key {
  organizationId: UUIDString;
  id: UUIDString;
  __typename?: 'LeadPropertyViewing_Key';
}

export interface LeadQualificationAssessment_Key {
  organizationId: UUIDString;
  id: UUIDString;
  __typename?: 'LeadQualificationAssessment_Key';
}

export interface LeadQualificationDetails_Key {
  organizationId: UUIDString;
  id: UUIDString;
  __typename?: 'LeadQualificationDetails_Key';
}

export interface LeadRequirementSuggestion_Key {
  organizationId: UUIDString;
  id: UUIDString;
  __typename?: 'LeadRequirementSuggestion_Key';
}

export interface LeadSource_Key {
  organizationId: UUIDString;
  id: UUIDString;
  __typename?: 'LeadSource_Key';
}

export interface Lead_Key {
  organizationId: UUIDString;
  id: UUIDString;
  __typename?: 'Lead_Key';
}

export interface ListingPublication_Key {
  organizationId: UUIDString;
  id: UUIDString;
  __typename?: 'ListingPublication_Key';
}

export interface MailchimpConnectionByWebhookData {
  connection?: {
    organizationId: UUIDString;
    audienceId?: string | null;
    webhookSecretCiphertext?: string | null;
    webhookSecretKeyId?: string | null;
  } & MailchimpConnection_Key;
}

export interface MailchimpConnectionByWebhookVariables {
  webhookKeyHash: string;
}

export interface MailchimpConnection_Key {
  organizationId: UUIDString;
  __typename?: 'MailchimpConnection_Key';
}

export interface MailchimpCredentialsData {
  connection?: {
    status: MailchimpConnectionStatus;
    accountId: string;
    dataCenter?: string | null;
    tokenCiphertext: string;
    tokenKeyId: string;
    audienceId?: string | null;
    webhookId?: string | null;
    lastComparedAt?: TimestampString | null;
    nextCompareAt?: TimestampString | null;
  };
}

export interface MailchimpCredentialsVariables {
  organizationId: UUIDString;
}

export interface MailchimpMember_Key {
  organizationId: UUIDString;
  contactId: UUIDString;
  __typename?: 'MailchimpMember_Key';
}

export interface MailchimpOverviewData {
  actor?: {
    role: MembershipRole;
  };
  connection?: {
    status: MailchimpConnectionStatus;
    accountName: string;
    audienceId?: string | null;
    audienceName?: string | null;
    webhookId?: string | null;
    lastSyncedAt?: TimestampString | null;
    lastComparedAt?: TimestampString | null;
    lastErrorCode?: string | null;
    connectedAt: TimestampString;
    connectedBy: {
      displayName: string;
    };
  };
  counts?: unknown | null;
  problems: ({
    contactId: UUIDString;
    contact: {
      fullName: string;
    };
    errorCode?: string | null;
    errorDetail?: string | null;
  })[];
}

export interface MailchimpOverviewVariables {
  organizationId: UUIDString;
  actorUid: string;
}

export interface MarkWebhookEndpointDeliveredData {
  webhookEndpoint_update?: WebhookEndpoint_Key | null;
}

export interface MarkWebhookEndpointDeliveredVariables {
  organizationId: UUIDString;
  id: UUIDString;
}

export interface MarkWebhookEndpointFailingData {
  webhookEndpoint_update?: WebhookEndpoint_Key | null;
}

export interface MarkWebhookEndpointFailingVariables {
  organizationId: UUIDString;
  id: UUIDString;
  failingSince: TimestampString;
  errorCode: string;
}

export interface Membership_Key {
  organizationId: UUIDString;
  id: UUIDString;
  __typename?: 'Membership_Key';
}

export interface MetaAdAccount_Key {
  organizationId: UUIDString;
  id: UUIDString;
  __typename?: 'MetaAdAccount_Key';
}

export interface MetaLeadConnection_Key {
  organizationId: UUIDString;
  id: UUIDString;
  __typename?: 'MetaLeadConnection_Key';
}

export interface MetaLeadEvent_Key {
  organizationId: UUIDString;
  id: UUIDString;
  __typename?: 'MetaLeadEvent_Key';
}

export interface MetaLeadForm_Key {
  organizationId: UUIDString;
  id: UUIDString;
  __typename?: 'MetaLeadForm_Key';
}

export interface MobileDevice_Key {
  organizationId: UUIDString;
  id: UUIDString;
  __typename?: 'MobileDevice_Key';
}

export interface OrganizationPortalConnection_Key {
  organizationId: UUIDString;
  id: UUIDString;
  __typename?: 'OrganizationPortalConnection_Key';
}

export interface Organization_Key {
  id: UUIDString;
  __typename?: 'Organization_Key';
}

export interface OutboundMessageJob_Key {
  organizationId: UUIDString;
  id: UUIDString;
  __typename?: 'OutboundMessageJob_Key';
}

export interface PageLeadFormBinding_Key {
  organizationId: UUIDString;
  pageId: UUIDString;
  __typename?: 'PageLeadFormBinding_Key';
}

export interface PagePublication_Key {
  organizationId: UUIDString;
  id: UUIDString;
  __typename?: 'PagePublication_Key';
}

export interface PageVersion_Key {
  organizationId: UUIDString;
  id: UUIDString;
  __typename?: 'PageVersion_Key';
}

export interface PaymentPlanInstallment_Key {
  organizationId: UUIDString;
  id: UUIDString;
  __typename?: 'PaymentPlanInstallment_Key';
}

export interface PaymentPlan_Key {
  organizationId: UUIDString;
  id: UUIDString;
  __typename?: 'PaymentPlan_Key';
}

export interface PendingWebsiteEnquiry_Key {
  organizationId: UUIDString;
  id: UUIDString;
  __typename?: 'PendingWebsiteEnquiry_Key';
}

export interface PipelineStage_Key {
  organizationId: UUIDString;
  pipelineId: UUIDString;
  id: UUIDString;
  __typename?: 'PipelineStage_Key';
}

export interface Pipeline_Key {
  organizationId: UUIDString;
  id: UUIDString;
  __typename?: 'Pipeline_Key';
}

export interface PortalFieldMapping_Key {
  organizationId: UUIDString;
  id: UUIDString;
  __typename?: 'PortalFieldMapping_Key';
}

export interface ProjectAmenity_Key {
  organizationId: UUIDString;
  id: UUIDString;
  __typename?: 'ProjectAmenity_Key';
}

export interface ProjectPhase_Key {
  organizationId: UUIDString;
  projectId: UUIDString;
  id: UUIDString;
  __typename?: 'ProjectPhase_Key';
}

export interface Project_Key {
  organizationId: UUIDString;
  id: UUIDString;
  __typename?: 'Project_Key';
}

export interface PropertyAmenity_Key {
  organizationId: UUIDString;
  id: UUIDString;
  __typename?: 'PropertyAmenity_Key';
}

export interface PropertyFeature_Key {
  organizationId: UUIDString;
  id: UUIDString;
  __typename?: 'PropertyFeature_Key';
}

export interface PropertyListing_Key {
  organizationId: UUIDString;
  id: UUIDString;
  __typename?: 'PropertyListing_Key';
}

export interface Property_Key {
  organizationId: UUIDString;
  id: UUIDString;
  __typename?: 'Property_Key';
}

export interface PublicationAttempt_Key {
  organizationId: UUIDString;
  id: UUIDString;
  __typename?: 'PublicationAttempt_Key';
}

export interface PurgeIntegrationHistoryData {
  deliveries: number;
  requests: number;
}

export interface PurgeIntegrationHistoryVariables {
  deliveriesBefore: TimestampString;
  requestsBefore: TimestampString;
}

export interface QueueWebhookDeliveriesData {
  queued?: number | null;
}

export interface QueueWebhookDeliveriesVariables {
  limit: number;
}

export interface RateLimitCounter_Key {
  bucketKey: string;
  __typename?: 'RateLimitCounter_Key';
}

export interface RegisterApiLeadSourceData {
  leadSource_insert: LeadSource_Key;
}

export interface RegisterApiLeadSourceVariables {
  organizationId: UUIDString;
}

export interface ReleaseMailchimpSyncData {
  released: number;
  synced: number;
}

export interface ReleaseMailchimpSyncVariables {
  organizationId: UUIDString;
  synced: boolean;
  errorCode?: string | null;
}

export interface ResendWebhookDeliveryData {
  webhookDelivery_update?: WebhookDelivery_Key | null;
  auditLog_insert: AuditLog_Key;
}

export interface ResendWebhookDeliveryVariables {
  organizationId: UUIDString;
  id: UUIDString;
  actorUid: string;
}

export interface RevokeApiKeyData {
  apiKey_update?: ApiKey_Key | null;
  webhooks: number;
  auditLog_insert: AuditLog_Key;
}

export interface RevokeApiKeyVariables {
  organizationId: UUIDString;
  id: UUIDString;
  actorUid: string;
}

export interface SaveMailchimpComparisonData {
  mailchimpConnection_updateMany: number;
}

export interface SaveMailchimpComparisonVariables {
  organizationId: UUIDString;
  audienceId: string;
  comparedAt: TimestampString;
  nextCompareAt: TimestampString;
}

export interface SaveMailchimpConnectionData {
  renewed?: MailchimpConnection_Key | null;
  members: number;
  old: number;
  created: MailchimpConnection_Key;
  auditLog_insert: AuditLog_Key;
}

export interface SaveMailchimpConnectionVariables {
  organizationId: UUIDString;
  actorUid: string;
  accountId: string;
  accountName: string;
  dataCenter?: string | null;
  tokenCiphertext: string;
  tokenKeyId: string;
  sameAccount: boolean;
}

export interface SaveMailchimpMemberData {
  mailchimpMember_upsert: MailchimpMember_Key;
}

export interface SaveMailchimpMemberVariables {
  organizationId: UUIDString;
  audienceId: string;
  contactId: UUIDString;
  email?: string | null;
  state?: string | null;
  stateAt?: TimestampString | null;
  tags?: string[] | null;
  checkedAt: TimestampString;
  syncedAt?: TimestampString | null;
  errorCode?: string | null;
  errorDetail?: string | null;
  nextAttemptAt?: TimestampString | null;
}

export interface SaveMailchimpWebhookData {
  saved?: MailchimpConnection_Key | null;
}

export interface SaveMailchimpWebhookVariables {
  organizationId: UUIDString;
  audienceId: string;
  webhookId: string;
  webhookKeyHash: string;
  webhookSecretCiphertext: string;
  webhookSecretKeyId: string;
}

export interface ScheduledAutomationJob_Key {
  organizationId: UUIDString;
  id: UUIDString;
  __typename?: 'ScheduledAutomationJob_Key';
}

export interface SetContactMarketingConsentData {
  given?: Contact_Key | null;
  withdrawn: number;
  auditLog_insert: AuditLog_Key;
}

export interface SetContactMarketingConsentVariables {
  organizationId: UUIDString;
  contactId: UUIDString;
  actorUid: string;
  given: boolean;
  email: string;
  note?: string | null;
}

export interface SetMailchimpMemberStateData {
  members: number;
}

export interface SetMailchimpMemberStateVariables {
  organizationId: UUIDString;
  email: string;
  state: string;
}

export interface SetWebhookEndpointStatusData {
  on?: WebhookEndpoint_Key | null;
  off?: WebhookEndpoint_Key | null;
  waiting: number;
  auditLog_insert: AuditLog_Key;
}

export interface SetWebhookEndpointStatusVariables {
  organizationId: UUIDString;
  id: UUIDString;
  actorUid: string;
  status: WebhookEndpointStatus;
  turnOn: boolean;
}

export interface StopMailchimpSyncData {
  mailchimpConnection_update?: MailchimpConnection_Key | null;
  inAppNotification_insert: InAppNotification_Key;
  auditLog_insert: AuditLog_Key;
}

export interface StopMailchimpSyncVariables {
  organizationId: UUIDString;
  status: MailchimpConnectionStatus;
  errorCode: string;
  title: string;
  body: string;
}

export interface SwitchOffWebhookEndpointData {
  webhookEndpoint_update?: WebhookEndpoint_Key | null;
  waiting: number;
  inAppNotification_insert: InAppNotification_Key;
  auditLog_insert: AuditLog_Key;
}

export interface SwitchOffWebhookEndpointVariables {
  organizationId: UUIDString;
  id: UUIDString;
  reason: string;
  errorCode: string;
  title: string;
  body: string;
}

export interface TouchApiKeyData {
  apiKey_update?: ApiKey_Key | null;
}

export interface TouchApiKeyVariables {
  organizationId: UUIDString;
  id: UUIDString;
}

export interface UserProfile_Key {
  uid: string;
  __typename?: 'UserProfile_Key';
}

export interface VideoCallGuest_Key {
  organizationId: UUIDString;
  id: UUIDString;
  __typename?: 'VideoCallGuest_Key';
}

export interface VideoCallInvitee_Key {
  organizationId: UUIDString;
  callId: UUIDString;
  membershipId: UUIDString;
  __typename?: 'VideoCallInvitee_Key';
}

export interface VideoCall_Key {
  organizationId: UUIDString;
  id: UUIDString;
  __typename?: 'VideoCall_Key';
}

export interface ViewingReminderAgreement_Key {
  organizationId: UUIDString;
  contactId: UUIDString;
  __typename?: 'ViewingReminderAgreement_Key';
}

export interface ViewingRequest_Key {
  organizationId: UUIDString;
  id: UUIDString;
  __typename?: 'ViewingRequest_Key';
}

export interface VoiceAssistantConfig_Key {
  organizationId: UUIDString;
  __typename?: 'VoiceAssistantConfig_Key';
}

export interface VoiceAssistantTestSession_Key {
  organizationId: UUIDString;
  id: UUIDString;
  __typename?: 'VoiceAssistantTestSession_Key';
}

export interface WebPushDevice_Key {
  organizationId: UUIDString;
  id: UUIDString;
  __typename?: 'WebPushDevice_Key';
}

export interface WebhookDeliveriesData {
  actor?: {
    role: MembershipRole;
  };
  endpoint?: {
    id: UUIDString;
  };
  deliveries: ({
    id: UUIDString;
    eventType: string;
    eventAt: TimestampString;
    status: WebhookDeliveryStatus;
    attempts: number;
    nextAttemptAt: TimestampString;
    responseStatus?: number | null;
    errorCode?: string | null;
    deliveredAt?: TimestampString | null;
  })[];
}

export interface WebhookDeliveriesVariables {
  organizationId: UUIDString;
  endpointId: UUIDString;
  actorUid: string;
}

export interface WebhookDeliveryContextData {
  delivery?: {
    id: UUIDString;
    eventId: UUIDString;
    eventType: string;
    targetId?: UUIDString | null;
    payload?: unknown | null;
    eventAt: TimestampString;
    status: WebhookDeliveryStatus;
    attempts: number;
    endpoint: {
      id: UUIDString;
      url: string;
      status: WebhookEndpointStatus;
      secretCiphertext: string;
      secretKeyId: string;
      createdByUid: string;
      failingSince?: TimestampString | null;
      apiKey?: {
        revokedAt?: TimestampString | null;
        expiresAt?: TimestampString | null;
      };
    };
  };
}

export interface WebhookDeliveryContextVariables {
  organizationId: UUIDString;
  id: UUIDString;
}

export interface WebhookDelivery_Key {
  organizationId: UUIDString;
  id: UUIDString;
  __typename?: 'WebhookDelivery_Key';
}

export interface WebhookEndpoint_Key {
  organizationId: UUIDString;
  id: UUIDString;
  __typename?: 'WebhookEndpoint_Key';
}

export interface WebsiteMedia_Key {
  organizationId: UUIDString;
  id: UUIDString;
  __typename?: 'WebsiteMedia_Key';
}

export interface WebsitePageEnquiry_Key {
  organizationId: UUIDString;
  id: UUIDString;
  __typename?: 'WebsitePageEnquiry_Key';
}

export interface WebsitePage_Key {
  organizationId: UUIDString;
  id: UUIDString;
  __typename?: 'WebsitePage_Key';
}

export interface WebsiteSectionTemplate_Key {
  organizationId: UUIDString;
  id: UUIDString;
  __typename?: 'WebsiteSectionTemplate_Key';
}

export interface Website_Key {
  organizationId: UUIDString;
  id: UUIDString;
  __typename?: 'Website_Key';
}

export interface WithdrawConsentFromMailchimpData {
  withdrawn?: number | null;
}

export interface WithdrawConsentFromMailchimpVariables {
  organizationId: UUIDString;
  email: string;
  at: TimestampString;
}

export interface WorkTask_Key {
  organizationId: UUIDString;
  id: UUIDString;
  __typename?: 'WorkTask_Key';
}

export interface WorkingHours_Key {
  organizationId: UUIDString;
  membershipId: UUIDString;
  __typename?: 'WorkingHours_Key';
}

/** Generated Node Admin SDK operation action function for the 'IntegrationsOverview' Query. Allow users to execute without passing in DataConnect. */
export function integrationsOverview(dc: DataConnect, vars: IntegrationsOverviewVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<IntegrationsOverviewData>>;
/** Generated Node Admin SDK operation action function for the 'IntegrationsOverview' Query. Allow users to pass in custom DataConnect instances. */
export function integrationsOverview(vars: IntegrationsOverviewVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<IntegrationsOverviewData>>;

/** Generated Node Admin SDK operation action function for the 'CreateApiKey' Mutation. Allow users to execute without passing in DataConnect. */
export function createApiKey(dc: DataConnect, vars: CreateApiKeyVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<CreateApiKeyData>>;
/** Generated Node Admin SDK operation action function for the 'CreateApiKey' Mutation. Allow users to pass in custom DataConnect instances. */
export function createApiKey(vars: CreateApiKeyVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<CreateApiKeyData>>;

/** Generated Node Admin SDK operation action function for the 'RevokeApiKey' Mutation. Allow users to execute without passing in DataConnect. */
export function revokeApiKey(dc: DataConnect, vars: RevokeApiKeyVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<RevokeApiKeyData>>;
/** Generated Node Admin SDK operation action function for the 'RevokeApiKey' Mutation. Allow users to pass in custom DataConnect instances. */
export function revokeApiKey(vars: RevokeApiKeyVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<RevokeApiKeyData>>;

/** Generated Node Admin SDK operation action function for the 'ApiKeyByHash' Query. Allow users to execute without passing in DataConnect. */
export function apiKeyByHash(dc: DataConnect, vars: ApiKeyByHashVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<ApiKeyByHashData>>;
/** Generated Node Admin SDK operation action function for the 'ApiKeyByHash' Query. Allow users to pass in custom DataConnect instances. */
export function apiKeyByHash(vars: ApiKeyByHashVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<ApiKeyByHashData>>;

/** Generated Node Admin SDK operation action function for the 'ApiKeyCreator' Query. Allow users to execute without passing in DataConnect. */
export function apiKeyCreator(dc: DataConnect, vars: ApiKeyCreatorVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<ApiKeyCreatorData>>;
/** Generated Node Admin SDK operation action function for the 'ApiKeyCreator' Query. Allow users to pass in custom DataConnect instances. */
export function apiKeyCreator(vars: ApiKeyCreatorVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<ApiKeyCreatorData>>;

/** Generated Node Admin SDK operation action function for the 'TouchApiKey' Mutation. Allow users to execute without passing in DataConnect. */
export function touchApiKey(dc: DataConnect, vars: TouchApiKeyVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<TouchApiKeyData>>;
/** Generated Node Admin SDK operation action function for the 'TouchApiKey' Mutation. Allow users to pass in custom DataConnect instances. */
export function touchApiKey(vars: TouchApiKeyVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<TouchApiKeyData>>;

/** Generated Node Admin SDK operation action function for the 'ContactMarketing' Query. Allow users to execute without passing in DataConnect. */
export function contactMarketing(dc: DataConnect, vars: ContactMarketingVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<ContactMarketingData>>;
/** Generated Node Admin SDK operation action function for the 'ContactMarketing' Query. Allow users to pass in custom DataConnect instances. */
export function contactMarketing(vars: ContactMarketingVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<ContactMarketingData>>;

/** Generated Node Admin SDK operation action function for the 'SetContactMarketingConsent' Mutation. Allow users to execute without passing in DataConnect. */
export function setContactMarketingConsent(dc: DataConnect, vars: SetContactMarketingConsentVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<SetContactMarketingConsentData>>;
/** Generated Node Admin SDK operation action function for the 'SetContactMarketingConsent' Mutation. Allow users to pass in custom DataConnect instances. */
export function setContactMarketingConsent(vars: SetContactMarketingConsentVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<SetContactMarketingConsentData>>;

/** Generated Node Admin SDK operation action function for the 'ApplyFormMarketingConsents' Mutation. Allow users to execute without passing in DataConnect. */
export function applyFormMarketingConsents(dc: DataConnect, vars: ApplyFormMarketingConsentsVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<ApplyFormMarketingConsentsData>>;
/** Generated Node Admin SDK operation action function for the 'ApplyFormMarketingConsents' Mutation. Allow users to pass in custom DataConnect instances. */
export function applyFormMarketingConsents(vars: ApplyFormMarketingConsentsVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<ApplyFormMarketingConsentsData>>;

/** Generated Node Admin SDK operation action function for the 'MailchimpOverview' Query. Allow users to execute without passing in DataConnect. */
export function mailchimpOverview(dc: DataConnect, vars: MailchimpOverviewVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<MailchimpOverviewData>>;
/** Generated Node Admin SDK operation action function for the 'MailchimpOverview' Query. Allow users to pass in custom DataConnect instances. */
export function mailchimpOverview(vars: MailchimpOverviewVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<MailchimpOverviewData>>;

/** Generated Node Admin SDK operation action function for the 'MailchimpCredentials' Query. Allow users to execute without passing in DataConnect. */
export function mailchimpCredentials(dc: DataConnect, vars: MailchimpCredentialsVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<MailchimpCredentialsData>>;
/** Generated Node Admin SDK operation action function for the 'MailchimpCredentials' Query. Allow users to pass in custom DataConnect instances. */
export function mailchimpCredentials(vars: MailchimpCredentialsVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<MailchimpCredentialsData>>;

/** Generated Node Admin SDK operation action function for the 'SaveMailchimpConnection' Mutation. Allow users to execute without passing in DataConnect. */
export function saveMailchimpConnection(dc: DataConnect, vars: SaveMailchimpConnectionVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<SaveMailchimpConnectionData>>;
/** Generated Node Admin SDK operation action function for the 'SaveMailchimpConnection' Mutation. Allow users to pass in custom DataConnect instances. */
export function saveMailchimpConnection(vars: SaveMailchimpConnectionVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<SaveMailchimpConnectionData>>;

/** Generated Node Admin SDK operation action function for the 'ChooseMailchimpAudience' Mutation. Allow users to execute without passing in DataConnect. */
export function chooseMailchimpAudience(dc: DataConnect, vars: ChooseMailchimpAudienceVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<ChooseMailchimpAudienceData>>;
/** Generated Node Admin SDK operation action function for the 'ChooseMailchimpAudience' Mutation. Allow users to pass in custom DataConnect instances. */
export function chooseMailchimpAudience(vars: ChooseMailchimpAudienceVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<ChooseMailchimpAudienceData>>;

/** Generated Node Admin SDK operation action function for the 'DisconnectMailchimp' Mutation. Allow users to execute without passing in DataConnect. */
export function disconnectMailchimp(dc: DataConnect, vars: DisconnectMailchimpVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<DisconnectMailchimpData>>;
/** Generated Node Admin SDK operation action function for the 'DisconnectMailchimp' Mutation. Allow users to pass in custom DataConnect instances. */
export function disconnectMailchimp(vars: DisconnectMailchimpVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<DisconnectMailchimpData>>;

/** Generated Node Admin SDK operation action function for the 'ActiveMailchimpConnections' Query. Allow users to execute without passing in DataConnect. */
export function activeMailchimpConnections(dc: DataConnect, vars: ActiveMailchimpConnectionsVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<ActiveMailchimpConnectionsData>>;
/** Generated Node Admin SDK operation action function for the 'ActiveMailchimpConnections' Query. Allow users to pass in custom DataConnect instances. */
export function activeMailchimpConnections(vars: ActiveMailchimpConnectionsVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<ActiveMailchimpConnectionsData>>;

/** Generated Node Admin SDK operation action function for the 'ClaimMailchimpSync' Mutation. Allow users to execute without passing in DataConnect. */
export function claimMailchimpSync(dc: DataConnect, vars: ClaimMailchimpSyncVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<ClaimMailchimpSyncData>>;
/** Generated Node Admin SDK operation action function for the 'ClaimMailchimpSync' Mutation. Allow users to pass in custom DataConnect instances. */
export function claimMailchimpSync(vars: ClaimMailchimpSyncVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<ClaimMailchimpSyncData>>;

/** Generated Node Admin SDK operation action function for the 'ReleaseMailchimpSync' Mutation. Allow users to execute without passing in DataConnect. */
export function releaseMailchimpSync(dc: DataConnect, vars: ReleaseMailchimpSyncVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<ReleaseMailchimpSyncData>>;
/** Generated Node Admin SDK operation action function for the 'ReleaseMailchimpSync' Mutation. Allow users to pass in custom DataConnect instances. */
export function releaseMailchimpSync(vars: ReleaseMailchimpSyncVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<ReleaseMailchimpSyncData>>;

/** Generated Node Admin SDK operation action function for the 'DueMailchimpContacts' Query. Allow users to execute without passing in DataConnect. */
export function dueMailchimpContacts(dc: DataConnect, vars: DueMailchimpContactsVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<DueMailchimpContactsData>>;
/** Generated Node Admin SDK operation action function for the 'DueMailchimpContacts' Query. Allow users to pass in custom DataConnect instances. */
export function dueMailchimpContacts(vars: DueMailchimpContactsVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<DueMailchimpContactsData>>;

/** Generated Node Admin SDK operation action function for the 'SaveMailchimpMember' Mutation. Allow users to execute without passing in DataConnect. */
export function saveMailchimpMember(dc: DataConnect, vars: SaveMailchimpMemberVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<SaveMailchimpMemberData>>;
/** Generated Node Admin SDK operation action function for the 'SaveMailchimpMember' Mutation. Allow users to pass in custom DataConnect instances. */
export function saveMailchimpMember(vars: SaveMailchimpMemberVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<SaveMailchimpMemberData>>;

/** Generated Node Admin SDK operation action function for the 'AgreedMailchimpAddresses' Query. Allow users to execute without passing in DataConnect. */
export function agreedMailchimpAddresses(dc: DataConnect, vars: AgreedMailchimpAddressesVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<AgreedMailchimpAddressesData>>;
/** Generated Node Admin SDK operation action function for the 'AgreedMailchimpAddresses' Query. Allow users to pass in custom DataConnect instances. */
export function agreedMailchimpAddresses(vars: AgreedMailchimpAddressesVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<AgreedMailchimpAddressesData>>;

/** Generated Node Admin SDK operation action function for the 'WithdrawConsentFromMailchimp' Mutation. Allow users to execute without passing in DataConnect. */
export function withdrawConsentFromMailchimp(dc: DataConnect, vars: WithdrawConsentFromMailchimpVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<WithdrawConsentFromMailchimpData>>;
/** Generated Node Admin SDK operation action function for the 'WithdrawConsentFromMailchimp' Mutation. Allow users to pass in custom DataConnect instances. */
export function withdrawConsentFromMailchimp(vars: WithdrawConsentFromMailchimpVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<WithdrawConsentFromMailchimpData>>;

/** Generated Node Admin SDK operation action function for the 'SetMailchimpMemberState' Mutation. Allow users to execute without passing in DataConnect. */
export function setMailchimpMemberState(dc: DataConnect, vars: SetMailchimpMemberStateVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<SetMailchimpMemberStateData>>;
/** Generated Node Admin SDK operation action function for the 'SetMailchimpMemberState' Mutation. Allow users to pass in custom DataConnect instances. */
export function setMailchimpMemberState(vars: SetMailchimpMemberStateVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<SetMailchimpMemberStateData>>;

/** Generated Node Admin SDK operation action function for the 'SaveMailchimpComparison' Mutation. Allow users to execute without passing in DataConnect. */
export function saveMailchimpComparison(dc: DataConnect, vars: SaveMailchimpComparisonVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<SaveMailchimpComparisonData>>;
/** Generated Node Admin SDK operation action function for the 'SaveMailchimpComparison' Mutation. Allow users to pass in custom DataConnect instances. */
export function saveMailchimpComparison(vars: SaveMailchimpComparisonVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<SaveMailchimpComparisonData>>;

/** Generated Node Admin SDK operation action function for the 'SaveMailchimpWebhook' Mutation. Allow users to execute without passing in DataConnect. */
export function saveMailchimpWebhook(dc: DataConnect, vars: SaveMailchimpWebhookVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<SaveMailchimpWebhookData>>;
/** Generated Node Admin SDK operation action function for the 'SaveMailchimpWebhook' Mutation. Allow users to pass in custom DataConnect instances. */
export function saveMailchimpWebhook(vars: SaveMailchimpWebhookVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<SaveMailchimpWebhookData>>;

/** Generated Node Admin SDK operation action function for the 'StopMailchimpSync' Mutation. Allow users to execute without passing in DataConnect. */
export function stopMailchimpSync(dc: DataConnect, vars: StopMailchimpSyncVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<StopMailchimpSyncData>>;
/** Generated Node Admin SDK operation action function for the 'StopMailchimpSync' Mutation. Allow users to pass in custom DataConnect instances. */
export function stopMailchimpSync(vars: StopMailchimpSyncVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<StopMailchimpSyncData>>;

/** Generated Node Admin SDK operation action function for the 'MailchimpConnectionByWebhook' Query. Allow users to execute without passing in DataConnect. */
export function mailchimpConnectionByWebhook(dc: DataConnect, vars: MailchimpConnectionByWebhookVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<MailchimpConnectionByWebhookData>>;
/** Generated Node Admin SDK operation action function for the 'MailchimpConnectionByWebhook' Query. Allow users to pass in custom DataConnect instances. */
export function mailchimpConnectionByWebhook(vars: MailchimpConnectionByWebhookVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<MailchimpConnectionByWebhookData>>;

/** Generated Node Admin SDK operation action function for the 'ApiLeads' Query. Allow users to execute without passing in DataConnect. */
export function apiLeads(dc: DataConnect, vars: ApiLeadsVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<ApiLeadsData>>;
/** Generated Node Admin SDK operation action function for the 'ApiLeads' Query. Allow users to pass in custom DataConnect instances. */
export function apiLeads(vars: ApiLeadsVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<ApiLeadsData>>;

/** Generated Node Admin SDK operation action function for the 'ApiContacts' Query. Allow users to execute without passing in DataConnect. */
export function apiContacts(dc: DataConnect, vars: ApiContactsVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<ApiContactsData>>;
/** Generated Node Admin SDK operation action function for the 'ApiContacts' Query. Allow users to pass in custom DataConnect instances. */
export function apiContacts(vars: ApiContactsVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<ApiContactsData>>;

/** Generated Node Admin SDK operation action function for the 'ApiListings' Query. Allow users to execute without passing in DataConnect. */
export function apiListings(dc: DataConnect, vars: ApiListingsVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<ApiListingsData>>;
/** Generated Node Admin SDK operation action function for the 'ApiListings' Query. Allow users to pass in custom DataConnect instances. */
export function apiListings(vars: ApiListingsVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<ApiListingsData>>;

/** Generated Node Admin SDK operation action function for the 'ApiViewings' Query. Allow users to execute without passing in DataConnect. */
export function apiViewings(dc: DataConnect, vars: ApiViewingsVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<ApiViewingsData>>;
/** Generated Node Admin SDK operation action function for the 'ApiViewings' Query. Allow users to pass in custom DataConnect instances. */
export function apiViewings(vars: ApiViewingsVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<ApiViewingsData>>;

/** Generated Node Admin SDK operation action function for the 'ApiDeals' Query. Allow users to execute without passing in DataConnect. */
export function apiDeals(dc: DataConnect, vars: ApiDealsVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<ApiDealsData>>;
/** Generated Node Admin SDK operation action function for the 'ApiDeals' Query. Allow users to pass in custom DataConnect instances. */
export function apiDeals(vars: ApiDealsVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<ApiDealsData>>;

/** Generated Node Admin SDK operation action function for the 'ApiLeadSource' Query. Allow users to execute without passing in DataConnect. */
export function apiLeadSource(dc: DataConnect, vars: ApiLeadSourceVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<ApiLeadSourceData>>;
/** Generated Node Admin SDK operation action function for the 'ApiLeadSource' Query. Allow users to pass in custom DataConnect instances. */
export function apiLeadSource(vars: ApiLeadSourceVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<ApiLeadSourceData>>;

/** Generated Node Admin SDK operation action function for the 'RegisterApiLeadSource' Mutation. Allow users to execute without passing in DataConnect. */
export function registerApiLeadSource(dc: DataConnect, vars: RegisterApiLeadSourceVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<RegisterApiLeadSourceData>>;
/** Generated Node Admin SDK operation action function for the 'RegisterApiLeadSource' Mutation. Allow users to pass in custom DataConnect instances. */
export function registerApiLeadSource(vars: RegisterApiLeadSourceVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<RegisterApiLeadSourceData>>;

/** Generated Node Admin SDK operation action function for the 'FindApiIdempotencyKey' Query. Allow users to execute without passing in DataConnect. */
export function findApiIdempotencyKey(dc: DataConnect, vars: FindApiIdempotencyKeyVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<FindApiIdempotencyKeyData>>;
/** Generated Node Admin SDK operation action function for the 'FindApiIdempotencyKey' Query. Allow users to pass in custom DataConnect instances. */
export function findApiIdempotencyKey(vars: FindApiIdempotencyKeyVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<FindApiIdempotencyKeyData>>;

/** Generated Node Admin SDK operation action function for the 'CaptureApiLead' Mutation. Allow users to execute without passing in DataConnect. */
export function captureApiLead(dc: DataConnect, vars: CaptureApiLeadVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<CaptureApiLeadData>>;
/** Generated Node Admin SDK operation action function for the 'CaptureApiLead' Mutation. Allow users to pass in custom DataConnect instances. */
export function captureApiLead(vars: CaptureApiLeadVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<CaptureApiLeadData>>;

/** Generated Node Admin SDK operation action function for the 'CreateWebhookEndpoint' Mutation. Allow users to execute without passing in DataConnect. */
export function createWebhookEndpoint(dc: DataConnect, vars: CreateWebhookEndpointVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<CreateWebhookEndpointData>>;
/** Generated Node Admin SDK operation action function for the 'CreateWebhookEndpoint' Mutation. Allow users to pass in custom DataConnect instances. */
export function createWebhookEndpoint(vars: CreateWebhookEndpointVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<CreateWebhookEndpointData>>;

/** Generated Node Admin SDK operation action function for the 'SetWebhookEndpointStatus' Mutation. Allow users to execute without passing in DataConnect. */
export function setWebhookEndpointStatus(dc: DataConnect, vars: SetWebhookEndpointStatusVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<SetWebhookEndpointStatusData>>;
/** Generated Node Admin SDK operation action function for the 'SetWebhookEndpointStatus' Mutation. Allow users to pass in custom DataConnect instances. */
export function setWebhookEndpointStatus(vars: SetWebhookEndpointStatusVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<SetWebhookEndpointStatusData>>;

/** Generated Node Admin SDK operation action function for the 'DeleteWebhookEndpoint' Mutation. Allow users to execute without passing in DataConnect. */
export function deleteWebhookEndpoint(dc: DataConnect, vars: DeleteWebhookEndpointVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<DeleteWebhookEndpointData>>;
/** Generated Node Admin SDK operation action function for the 'DeleteWebhookEndpoint' Mutation. Allow users to pass in custom DataConnect instances. */
export function deleteWebhookEndpoint(vars: DeleteWebhookEndpointVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<DeleteWebhookEndpointData>>;

/** Generated Node Admin SDK operation action function for the 'WebhookDeliveries' Query. Allow users to execute without passing in DataConnect. */
export function webhookDeliveries(dc: DataConnect, vars: WebhookDeliveriesVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<WebhookDeliveriesData>>;
/** Generated Node Admin SDK operation action function for the 'WebhookDeliveries' Query. Allow users to pass in custom DataConnect instances. */
export function webhookDeliveries(vars: WebhookDeliveriesVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<WebhookDeliveriesData>>;

/** Generated Node Admin SDK operation action function for the 'ResendWebhookDelivery' Mutation. Allow users to execute without passing in DataConnect. */
export function resendWebhookDelivery(dc: DataConnect, vars: ResendWebhookDeliveryVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<ResendWebhookDeliveryData>>;
/** Generated Node Admin SDK operation action function for the 'ResendWebhookDelivery' Mutation. Allow users to pass in custom DataConnect instances. */
export function resendWebhookDelivery(vars: ResendWebhookDeliveryVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<ResendWebhookDeliveryData>>;

/** Generated Node Admin SDK operation action function for the 'QueueWebhookDeliveries' Mutation. Allow users to execute without passing in DataConnect. */
export function queueWebhookDeliveries(dc: DataConnect, vars: QueueWebhookDeliveriesVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<QueueWebhookDeliveriesData>>;
/** Generated Node Admin SDK operation action function for the 'QueueWebhookDeliveries' Mutation. Allow users to pass in custom DataConnect instances. */
export function queueWebhookDeliveries(vars: QueueWebhookDeliveriesVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<QueueWebhookDeliveriesData>>;

/** Generated Node Admin SDK operation action function for the 'DueWebhookDeliveries' Query. Allow users to execute without passing in DataConnect. */
export function dueWebhookDeliveries(dc: DataConnect, vars: DueWebhookDeliveriesVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<DueWebhookDeliveriesData>>;
/** Generated Node Admin SDK operation action function for the 'DueWebhookDeliveries' Query. Allow users to pass in custom DataConnect instances. */
export function dueWebhookDeliveries(vars: DueWebhookDeliveriesVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<DueWebhookDeliveriesData>>;

/** Generated Node Admin SDK operation action function for the 'ClaimWebhookDelivery' Mutation. Allow users to execute without passing in DataConnect. */
export function claimWebhookDelivery(dc: DataConnect, vars: ClaimWebhookDeliveryVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<ClaimWebhookDeliveryData>>;
/** Generated Node Admin SDK operation action function for the 'ClaimWebhookDelivery' Mutation. Allow users to pass in custom DataConnect instances. */
export function claimWebhookDelivery(vars: ClaimWebhookDeliveryVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<ClaimWebhookDeliveryData>>;

/** Generated Node Admin SDK operation action function for the 'WebhookDeliveryContext' Query. Allow users to execute without passing in DataConnect. */
export function webhookDeliveryContext(dc: DataConnect, vars: WebhookDeliveryContextVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<WebhookDeliveryContextData>>;
/** Generated Node Admin SDK operation action function for the 'WebhookDeliveryContext' Query. Allow users to pass in custom DataConnect instances. */
export function webhookDeliveryContext(vars: WebhookDeliveryContextVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<WebhookDeliveryContextData>>;

/** Generated Node Admin SDK operation action function for the 'FinishWebhookDelivery' Mutation. Allow users to execute without passing in DataConnect. */
export function finishWebhookDelivery(dc: DataConnect, vars: FinishWebhookDeliveryVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<FinishWebhookDeliveryData>>;
/** Generated Node Admin SDK operation action function for the 'FinishWebhookDelivery' Mutation. Allow users to pass in custom DataConnect instances. */
export function finishWebhookDelivery(vars: FinishWebhookDeliveryVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<FinishWebhookDeliveryData>>;

/** Generated Node Admin SDK operation action function for the 'MarkWebhookEndpointDelivered' Mutation. Allow users to execute without passing in DataConnect. */
export function markWebhookEndpointDelivered(dc: DataConnect, vars: MarkWebhookEndpointDeliveredVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<MarkWebhookEndpointDeliveredData>>;
/** Generated Node Admin SDK operation action function for the 'MarkWebhookEndpointDelivered' Mutation. Allow users to pass in custom DataConnect instances. */
export function markWebhookEndpointDelivered(vars: MarkWebhookEndpointDeliveredVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<MarkWebhookEndpointDeliveredData>>;

/** Generated Node Admin SDK operation action function for the 'MarkWebhookEndpointFailing' Mutation. Allow users to execute without passing in DataConnect. */
export function markWebhookEndpointFailing(dc: DataConnect, vars: MarkWebhookEndpointFailingVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<MarkWebhookEndpointFailingData>>;
/** Generated Node Admin SDK operation action function for the 'MarkWebhookEndpointFailing' Mutation. Allow users to pass in custom DataConnect instances. */
export function markWebhookEndpointFailing(vars: MarkWebhookEndpointFailingVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<MarkWebhookEndpointFailingData>>;

/** Generated Node Admin SDK operation action function for the 'SwitchOffWebhookEndpoint' Mutation. Allow users to execute without passing in DataConnect. */
export function switchOffWebhookEndpoint(dc: DataConnect, vars: SwitchOffWebhookEndpointVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<SwitchOffWebhookEndpointData>>;
/** Generated Node Admin SDK operation action function for the 'SwitchOffWebhookEndpoint' Mutation. Allow users to pass in custom DataConnect instances. */
export function switchOffWebhookEndpoint(vars: SwitchOffWebhookEndpointVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<SwitchOffWebhookEndpointData>>;

/** Generated Node Admin SDK operation action function for the 'PurgeIntegrationHistory' Mutation. Allow users to execute without passing in DataConnect. */
export function purgeIntegrationHistory(dc: DataConnect, vars: PurgeIntegrationHistoryVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<PurgeIntegrationHistoryData>>;
/** Generated Node Admin SDK operation action function for the 'PurgeIntegrationHistory' Mutation. Allow users to pass in custom DataConnect instances. */
export function purgeIntegrationHistory(vars: PurgeIntegrationHistoryVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<PurgeIntegrationHistoryData>>;

