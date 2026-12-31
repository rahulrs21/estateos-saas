import { ConnectorConfig, DataConnect, OperationOptions, ExecuteOperationResponse } from 'firebase-admin/data-connect';

export const connectorConfig: ConnectorConfig;

export type TimestampString = string;
export type UUIDString = string;
export type Int64String = string;
export type DateString = string;

export enum ActivityKind {
  ORGANIZATION_CREATED = "ORGANIZATION_CREATED",
  ORGANIZATION_SWITCHED = "ORGANIZATION_SWITCHED",
  ORGANIZATION_UPDATED = "ORGANIZATION_UPDATED",
  BRANCH_CREATED = "BRANCH_CREATED",
  MEMBERSHIP_INVITED = "MEMBERSHIP_INVITED",
  INVITATION_ACCEPTED = "INVITATION_ACCEPTED",
  MEMBERSHIP_APPROVED = "MEMBERSHIP_APPROVED",
  MEMBERSHIP_SUSPENDED = "MEMBERSHIP_SUSPENDED",
  MEMBERSHIP_REVOKED = "MEMBERSHIP_REVOKED",
  MEMBERSHIP_REMOVED = "MEMBERSHIP_REMOVED",
  MEMBERSHIP_ROLE_CHANGED = "MEMBERSHIP_ROLE_CHANGED",
  INVITATION_REVOKED = "INVITATION_REVOKED",
  INVITATION_REISSUED = "INVITATION_REISSUED",
  INVITATION_DELIVERY_PREVIEW = "INVITATION_DELIVERY_PREVIEW",
  INVITATION_DELIVERY_ACCEPTED = "INVITATION_DELIVERY_ACCEPTED",
  INVITATION_DELIVERY_FAILED = "INVITATION_DELIVERY_FAILED",
  LEAD_CREATED = "LEAD_CREATED",
  LEAD_UPDATED = "LEAD_UPDATED",
  LEAD_DISTRIBUTION_RULE_UPDATED = "LEAD_DISTRIBUTION_RULE_UPDATED",
  AGENT_AVAILABILITY_UPDATED = "AGENT_AVAILABILITY_UPDATED",
  LEAD_NOTE_ADDED = "LEAD_NOTE_ADDED",
  LEAD_STATUS_CHANGED = "LEAD_STATUS_CHANGED",
  LEAD_ASSIGNED = "LEAD_ASSIGNED",
  FOLLOW_UP_SCHEDULED = "FOLLOW_UP_SCHEDULED",
  FOLLOW_UP_COMPLETED = "FOLLOW_UP_COMPLETED",
  CONTACT_CREATED = "CONTACT_CREATED",
  CONTACT_UPDATED = "CONTACT_UPDATED",
  PIPELINE_INITIALIZED = "PIPELINE_INITIALIZED",
  LEAD_ARCHIVED = "LEAD_ARCHIVED",
  LEAD_FORM_CREATED = "LEAD_FORM_CREATED",
  LEAD_FORM_UPDATED = "LEAD_FORM_UPDATED",
  WEBSITE_LEAD_CAPTURED = "WEBSITE_LEAD_CAPTURED",
  DEVELOPER_CREATED = "DEVELOPER_CREATED",
  DEVELOPER_UPDATED = "DEVELOPER_UPDATED",
  DEVELOPER_ARCHIVED = "DEVELOPER_ARCHIVED",
  PROJECT_CREATED = "PROJECT_CREATED",
  PROJECT_UPDATED = "PROJECT_UPDATED",
  PROJECT_ARCHIVED = "PROJECT_ARCHIVED",
  BUILDING_CREATED = "BUILDING_CREATED",
  BUILDING_UPDATED = "BUILDING_UPDATED",
  BUILDING_ARCHIVED = "BUILDING_ARCHIVED",
  PROPERTY_CREATED = "PROPERTY_CREATED",
  PROPERTY_UPDATED = "PROPERTY_UPDATED",
  PROPERTY_ARCHIVED = "PROPERTY_ARCHIVED",
  PROPERTY_LISTING_CREATED = "PROPERTY_LISTING_CREATED",
  PROPERTY_LISTING_UPDATED = "PROPERTY_LISTING_UPDATED",
  PROPERTY_LISTING_ARCHIVED = "PROPERTY_LISTING_ARCHIVED",
  FLOOR_PLAN_CREATED = "FLOOR_PLAN_CREATED",
  FLOOR_PLAN_UPDATED = "FLOOR_PLAN_UPDATED",
  FLOOR_PLAN_ARCHIVED = "FLOOR_PLAN_ARCHIVED",
  PAYMENT_PLAN_CREATED = "PAYMENT_PLAN_CREATED",
  PAYMENT_PLAN_UPDATED = "PAYMENT_PLAN_UPDATED",
  PAYMENT_PLAN_ARCHIVED = "PAYMENT_PLAN_ARCHIVED",
  PROPERTY_AMENITY_CHANGED = "PROPERTY_AMENITY_CHANGED",
  PROPERTY_FEATURE_CREATED = "PROPERTY_FEATURE_CREATED",
  PROPERTY_FEATURE_UPDATED = "PROPERTY_FEATURE_UPDATED",
  PROPERTY_FEATURE_ARCHIVED = "PROPERTY_FEATURE_ARCHIVED",
  LEAD_PROPERTY_INTEREST_CHANGED = "LEAD_PROPERTY_INTEREST_CHANGED",
  LEAD_PRIMARY_INTEREST_CHANGED = "LEAD_PRIMARY_INTEREST_CHANGED",
  LEAD_PROPERTY_VIEWING_SCHEDULED = "LEAD_PROPERTY_VIEWING_SCHEDULED",
  LEAD_PROPERTY_VIEWING_UPDATED = "LEAD_PROPERTY_VIEWING_UPDATED",
  LEAD_VIEWING_REQUEST_CHANGED = "LEAD_VIEWING_REQUEST_CHANGED",
  PORTAL_CONNECTION_UPDATED = "PORTAL_CONNECTION_UPDATED",
  PORTAL_FIELD_MAPPING_CHANGED = "PORTAL_FIELD_MAPPING_CHANGED",
  LISTING_PUBLICATION_VALIDATED = "LISTING_PUBLICATION_VALIDATED",
  FEED_GENERATION_RECORDED = "FEED_GENERATION_RECORDED",
  AI_CONVERSATION_DELETED = "AI_CONVERSATION_DELETED",
  AI_CONTENT_DRAFT_CREATED = "AI_CONTENT_DRAFT_CREATED",
  AI_CONTENT_DRAFT_STATUS_CHANGED = "AI_CONTENT_DRAFT_STATUS_CHANGED",
  AI_CONTENT_DRAFT_DELETED = "AI_CONTENT_DRAFT_DELETED",
  AI_CONTENT_TEMPLATE_CHANGED = "AI_CONTENT_TEMPLATE_CHANGED",
  AI_BRAND_PROFILE_UPDATED = "AI_BRAND_PROFILE_UPDATED",
  LEAD_QUALIFICATION_UPDATED = "LEAD_QUALIFICATION_UPDATED",
  AI_LEAD_PRIORITY_REVIEWED = "AI_LEAD_PRIORITY_REVIEWED",
  WEBSITE_UPDATED = "WEBSITE_UPDATED",
  WEBSITE_PAGE_CREATED = "WEBSITE_PAGE_CREATED",
  WEBSITE_PAGE_STATUS_CHANGED = "WEBSITE_PAGE_STATUS_CHANGED",
  WEBSITE_PAGE_PUBLISHED = "WEBSITE_PAGE_PUBLISHED",
  WEBSITE_PAGE_UNPUBLISHED = "WEBSITE_PAGE_UNPUBLISHED",
  WEBSITE_PAGE_FORM_CHANGED = "WEBSITE_PAGE_FORM_CHANGED",
  WEBSITE_PAGE_ARCHIVED = "WEBSITE_PAGE_ARCHIVED",
  WEBSITE_ENQUIRY_RECOVERED = "WEBSITE_ENQUIRY_RECOVERED",
  WEBSITE_ENQUIRY_DISMISSED = "WEBSITE_ENQUIRY_DISMISSED",
  WEBSITE_AGENT_CARD_UPDATED = "WEBSITE_AGENT_CARD_UPDATED",
  WEBSITE_MEDIA_UPLOADED = "WEBSITE_MEDIA_UPLOADED",
  WEBSITE_MEDIA_UPDATED = "WEBSITE_MEDIA_UPDATED",
  WEBSITE_MEDIA_ARCHIVED = "WEBSITE_MEDIA_ARCHIVED",
  WEBSITE_SECTION_TEMPLATE_SAVED = "WEBSITE_SECTION_TEMPLATE_SAVED",
  WEBSITE_SECTION_TEMPLATE_DELETED = "WEBSITE_SECTION_TEMPLATE_DELETED",
  AUTOMATION_WORKFLOW_CHANGED = "AUTOMATION_WORKFLOW_CHANGED",
  AUTOMATION_EXECUTION_CHANGED = "AUTOMATION_EXECUTION_CHANGED",
  AUTOMATION_APPROVAL_CHANGED = "AUTOMATION_APPROVAL_CHANGED",
  WORK_TASK_CHANGED = "WORK_TASK_CHANGED",
  CALL_LOGGED = "CALL_LOGGED",
  CALL_UPDATED = "CALL_UPDATED",
  COMMUNICATION_SETTINGS_UPDATED = "COMMUNICATION_SETTINGS_UPDATED",
  COMMUNICATION_SUPPRESSION_CHANGED = "COMMUNICATION_SUPPRESSION_CHANGED",
  COMMUNICATION_PROVIDER_CHANGED = "COMMUNICATION_PROVIDER_CHANGED",
  PHONE_LINE_CHANGED = "PHONE_LINE_CHANGED",
  LIVE_CALLING_ATTESTATION_CHANGED = "LIVE_CALLING_ATTESTATION_CHANGED",
  CALL_STARTED = "CALL_STARTED",
  CALL_CONSENT_CHANGED = "CALL_CONSENT_CHANGED",
  CALL_RECORDING_CHANGED = "CALL_RECORDING_CHANGED",
  CALL_TRANSCRIPT_CHANGED = "CALL_TRANSCRIPT_CHANGED",
  CALL_MEDIA_ACCESSED = "CALL_MEDIA_ACCESSED",
  CALL_AI_SUMMARY_CHANGED = "CALL_AI_SUMMARY_CHANGED",
  VOICE_ASSISTANT_UPDATED = "VOICE_ASSISTANT_UPDATED",
  VOICE_ASSISTANT_TEST_STARTED = "VOICE_ASSISTANT_TEST_STARTED",
  MEETING_SCHEDULED = "MEETING_SCHEDULED",
  MEETING_UPDATED = "MEETING_UPDATED",
  MEETING_COMPLETED = "MEETING_COMPLETED",
  MEETING_SUMMARY_CHANGED = "MEETING_SUMMARY_CHANGED",
  COMMUNICATION_SIMULATION_CHANGED = "COMMUNICATION_SIMULATION_CHANGED",
  INBOX_CONVERSATION_CHANGED = "INBOX_CONVERSATION_CHANGED",
  INBOX_ASSIGNED = "INBOX_ASSIGNED",
  INBOX_NOTE_ADDED = "INBOX_NOTE_ADDED",
  INBOX_LINKED = "INBOX_LINKED",
  CHANNEL_CONNECTION_CHANGED = "CHANNEL_CONNECTION_CHANGED",
  INBOX_OUTBOUND_CHANGED = "INBOX_OUTBOUND_CHANGED",
  INBOX_SETTINGS_UPDATED = "INBOX_SETTINGS_UPDATED",
  INBOX_ATTACHMENT_ACCESSED = "INBOX_ATTACHMENT_ACCESSED",
  INBOX_AI_GENERATED = "INBOX_AI_GENERATED",
  AD_LEAD_CAPTURED = "AD_LEAD_CAPTURED",
  META_LEAD_PAGE_CONNECTED = "META_LEAD_PAGE_CONNECTED",
  META_LEAD_PAGE_DISCONNECTED = "META_LEAD_PAGE_DISCONNECTED",
  META_LEAD_FORM_UPDATED = "META_LEAD_FORM_UPDATED",
  LEAD_SOURCES_FILLED = "LEAD_SOURCES_FILLED",
  CAMPAIGN_CHANGED = "CAMPAIGN_CHANGED",
  CAMPAIGN_SPEND_CHANGED = "CAMPAIGN_SPEND_CHANGED",
  META_AD_ACCOUNT_CONNECTED = "META_AD_ACCOUNT_CONNECTED",
  META_AD_ACCOUNT_DISCONNECTED = "META_AD_ACCOUNT_DISCONNECTED",
  AD_PLATFORM_ACCOUNT_CONNECTED = "AD_PLATFORM_ACCOUNT_CONNECTED",
  AD_PLATFORM_ACCOUNT_DISCONNECTED = "AD_PLATFORM_ACCOUNT_DISCONNECTED",
  LEAD_RESPONSE_MARKED = "LEAD_RESPONSE_MARKED",
  AI_CALL_SETTINGS_UPDATED = "AI_CALL_SETTINGS_UPDATED",
  AI_CALL_STARTED = "AI_CALL_STARTED",
  AI_CALL_COMPLETED = "AI_CALL_COMPLETED",
  AI_CALL_SKIPPED = "AI_CALL_SKIPPED",
  LEAD_REQUIREMENT_SUGGESTION_DECIDED = "LEAD_REQUIREMENT_SUGGESTION_DECIDED",
  VIDEO_CALL_CREATED = "VIDEO_CALL_CREATED",
  VIDEO_CALL_STARTED = "VIDEO_CALL_STARTED",
  VIDEO_CALL_ENDED = "VIDEO_CALL_ENDED",
  VIDEO_CALL_UPDATED = "VIDEO_CALL_UPDATED",
  VIDEO_CALL_GUEST_DECIDED = "VIDEO_CALL_GUEST_DECIDED",
  API_KEY_CREATED = "API_KEY_CREATED",
  API_KEY_REVOKED = "API_KEY_REVOKED",
  API_LEAD_CAPTURED = "API_LEAD_CAPTURED",
  WEBHOOK_ENDPOINT_CHANGED = "WEBHOOK_ENDPOINT_CHANGED",
  CONTACT_MARKETING_CONSENT_CHANGED = "CONTACT_MARKETING_CONSENT_CHANGED",
  MAILCHIMP_CHANGED = "MAILCHIMP_CHANGED",
  DEAL_CREATED = "DEAL_CREATED",
  DEAL_UPDATED = "DEAL_UPDATED",
  DEAL_STAGE_CHANGED = "DEAL_STAGE_CHANGED",
  DEAL_WON = "DEAL_WON",
  DEAL_LOST = "DEAL_LOST",
  DEAL_REOPENED = "DEAL_REOPENED",
  DEAL_FEE_CHANGED = "DEAL_FEE_CHANGED",
  COMMISSION_SETTINGS_CHANGED = "COMMISSION_SETTINGS_CHANGED",
  DEAL_DOCUMENT_CHANGED = "DEAL_DOCUMENT_CHANGED",
  DEAL_DOCUMENT_OPENED = "DEAL_DOCUMENT_OPENED",
}
export enum DealDocumentStatus {
  PENDING = "PENDING",
  ACTIVE = "ACTIVE",
  REMOVED = "REMOVED",
  DELETING = "DELETING",
  DELETED = "DELETED",
}
export enum DealEventKind {
  CREATED = "CREATED",
  TERMS_CHANGED = "TERMS_CHANGED",
  STAGE_CHANGED = "STAGE_CHANGED",
  WIN_REQUESTED = "WIN_REQUESTED",
  WIN_DECLINED = "WIN_DECLINED",
  WON = "WON",
  LOST = "LOST",
  REOPENED = "REOPENED",
  AGENT_CHANGED = "AGENT_CHANGED",
  PARTY_ADDED = "PARTY_ADDED",
  PARTY_REMOVED = "PARTY_REMOVED",
  NOTE = "NOTE",
  DOCUMENT_ADDED = "DOCUMENT_ADDED",
  DOCUMENT_REMOVED = "DOCUMENT_REMOVED",
  DOCUMENT_RESTORED = "DOCUMENT_RESTORED",
  DOCUMENT_DELETED = "DOCUMENT_DELETED",
  CHECKLIST_CHANGED = "CHECKLIST_CHANGED",
}
export enum DealFeePayer {
  BUYER = "BUYER",
  SELLER = "SELLER",
  LANDLORD = "LANDLORD",
  TENANT = "TENANT",
  DEVELOPER = "DEVELOPER",
}
export enum DealFeeStatus {
  EXPECTED = "EXPECTED",
  INVOICED = "INVOICED",
  RECEIVED = "RECEIVED",
}
export enum DealPartyRole {
  BUYER = "BUYER",
  SELLER = "SELLER",
  LANDLORD = "LANDLORD",
  TENANT = "TENANT",
  PARTNER_BROKER = "PARTNER_BROKER",
  DEVELOPER = "DEVELOPER",
  OTHER = "OTHER",
}
export enum DealShareStatus {
  NOT_DUE = "NOT_DUE",
  DUE = "DUE",
  PAID = "PAID",
}
export enum DealStage {
  OFFER = "OFFER",
  RESERVED = "RESERVED",
  SPA_SIGNED = "SPA_SIGNED",
  OQOOD_REGISTERED = "OQOOD_REGISTERED",
  FORM_F_SIGNED = "FORM_F_SIGNED",
  NOC_RECEIVED = "NOC_RECEIVED",
  TRANSFERRED = "TRANSFERRED",
  CONTRACT_SIGNED = "CONTRACT_SIGNED",
  EJARI_REGISTERED = "EJARI_REGISTERED",
}
export enum DealStatus {
  OPEN = "OPEN",
  WON = "WON",
  LOST = "LOST",
}
export enum DealType {
  OFF_PLAN_SALE = "OFF_PLAN_SALE",
  READY_SALE = "READY_SALE",
  RENTAL = "RENTAL",
}
export enum InventoryStatus {
  DRAFT = "DRAFT",
  AVAILABLE = "AVAILABLE",
  RESERVED = "RESERVED",
  SOLD = "SOLD",
  RENTED = "RENTED",
  INACTIVE = "INACTIVE",
}
export enum LeadStatus {
  NEW = "NEW",
  CONTACTED = "CONTACTED",
  QUALIFIED = "QUALIFIED",
  LOST = "LOST",
  CONVERTED = "CONVERTED",
  VIEWING_SCHEDULED = "VIEWING_SCHEDULED",
  VIEWING_COMPLETED = "VIEWING_COMPLETED",
  NEGOTIATION = "NEGOTIATION",
  WON = "WON",
}
export enum ListingStatus {
  DRAFT = "DRAFT",
  PENDING_REVIEW = "PENDING_REVIEW",
  APPROVED = "APPROVED",
  ACTIVE = "ACTIVE",
  PAUSED = "PAUSED",
  CLOSED = "CLOSED",
  ARCHIVED = "ARCHIVED",
  UNDER_OFFER = "UNDER_OFFER",
  SOLD = "SOLD",
  RENTED = "RENTED",
  WITHDRAWN = "WITHDRAWN",
  EXPIRED = "EXPIRED",
}
export enum MarketType {
  OFF_PLAN = "OFF_PLAN",
  SECONDARY = "SECONDARY",
}
export enum MembershipRole {
  OWNER = "OWNER",
  ADMIN = "ADMIN",
  MANAGER = "MANAGER",
  AGENT = "AGENT",
}
export enum TransactionType {
  BUY = "BUY",
  RENT = "RENT",
  INVEST = "INVEST",
}

export interface ActivateDealDocumentData {
  changed?: DealDocument_Key | null;
  dealEvent_insert: DealEvent_Key;
  auditLog_insert: AuditLog_Key;
}

export interface ActivateDealDocumentVariables {
  organizationId: UUIDString;
  actorUid: string;
  dealId: UUIDString;
  id: UUIDString;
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

export interface AddDealNoteData {
  dealEvent_insert: DealEvent_Key;
}

export interface AddDealNoteVariables {
  organizationId: UUIDString;
  id: UUIDString;
  actorUid: string;
  note: string;
}

export interface AddDealPartyData {
  dealParty_insert: DealParty_Key;
  dealEvent_insert: DealEvent_Key;
  auditLog_insert: AuditLog_Key;
}

export interface AddDealPartyVariables {
  organizationId: UUIDString;
  id: UUIDString;
  actorUid: string;
  partyId: UUIDString;
  role: DealPartyRole;
  name: string;
  company?: string | null;
  phone?: string | null;
  email?: string | null;
  metadata: unknown;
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

export interface ApiIdempotencyKey_Key {
  organizationId: UUIDString;
  id: UUIDString;
  __typename?: 'ApiIdempotencyKey_Key';
}

export interface ApiKey_Key {
  organizationId: UUIDString;
  id: UUIDString;
  __typename?: 'ApiKey_Key';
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

export interface CampaignDealsData {
  actor?: {
    id: UUIDString;
    role: MembershipRole;
  };
  campaigns?: unknown[] | null;
}

export interface CampaignDealsVariables {
  organizationId: UUIDString;
  actorUid: string;
  from: TimestampString;
  to: TimestampString;
  campaignKey?: string | null;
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

export interface ChangeDealAgentData {
  changed?: Deal_Key | null;
  dealEvent_insert: DealEvent_Key;
  auditLog_insert: AuditLog_Key;
  notice: InAppNotification_Key;
}

export interface ChangeDealAgentVariables {
  organizationId: UUIDString;
  id: UUIDString;
  actorUid: string;
  revision: number;
  responsibleMembershipId: UUIDString;
  metadata: unknown;
  notify?: boolean;
  notifyMembershipId?: UUIDString | null;
  noticeTitle?: string;
  noticeBody?: string;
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

export interface CommissionSettings_Key {
  organizationId: UUIDString;
  __typename?: 'CommissionSettings_Key';
}

export interface CommissionSetupData {
  actor?: {
    id: UUIDString;
    role: MembershipRole;
  };
  settings?: {
    vatRegistered: boolean;
    updatedAt: TimestampString;
  };
  members: ({
    id: UUIDString;
    role: MembershipRole;
    email: string;
    userProfile?: {
      displayName: string;
    };
  })[];
  defaults: ({
    membershipId: UUIDString;
    shareBps: number;
  })[];
}

export interface CommissionSetupVariables {
  organizationId: UUIDString;
  actorUid: string;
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

export interface Contact_Key {
  organizationId: UUIDString;
  id: UUIDString;
  __typename?: 'Contact_Key';
}

export interface CreateDealData {
  deal_insert: Deal_Key;
  dealEvent_insert: DealEvent_Key;
  activity_insert: Activity_Key;
  auditLog_insert: AuditLog_Key;
  dealCreatedEvent: AutomationEvent_Key;
  leadChange?: Lead_Key | null;
  leadFirstResponse: number;
  leadActivity: Activity_Key;
  leadAudit: AuditLog_Key;
  leadEvent: AutomationEvent_Key;
  notice: InAppNotification_Key;
}

export interface CreateDealDocumentData {
  dealDocument_insert: DealDocument_Key;
}

export interface CreateDealDocumentVariables {
  organizationId: UUIDString;
  actorUid: string;
  dealId: UUIDString;
  id: UUIDString;
  item: string;
  label?: string | null;
  identity: boolean;
  fileName: string;
  contentType: string;
  byteSize: number;
  storagePath: string;
}

export interface CreateDealFeeData {
  dealFee_insert: DealFee_Key;
  added1: DealShare_Key;
  added2: DealShare_Key;
  added3: DealShare_Key;
  added4: DealShare_Key;
  auditLog_insert: AuditLog_Key;
}

export interface CreateDealFeeVariables {
  organizationId: UUIDString;
  actorUid: string;
  dealId: UUIDString;
  id: UUIDString;
  dealRevision: number;
  payer: DealFeePayer;
  rateBps?: number | null;
  baseMinor: Int64String;
  amountMinor: Int64String;
  vatBps: number;
  vatMinor: Int64String;
  partnerName?: string | null;
  partnerBps: number;
  partnerMinor: Int64String;
  agentsMinor: Int64String;
  agencyMinor: Int64String;
  memberIds: UUIDString[];
  shareStatus?: DealShareStatus;
  metadata: unknown;
  share1?: boolean;
  member1?: UUIDString;
  bps1?: number;
  amount1?: Int64String;
  share2?: boolean;
  member2?: UUIDString;
  bps2?: number;
  amount2?: Int64String;
  share3?: boolean;
  member3?: UUIDString;
  bps3?: number;
  amount3?: Int64String;
  share4?: boolean;
  member4?: UUIDString;
  bps4?: number;
  amount4?: Int64String;
}

export interface CreateDealVariables {
  organizationId: UUIDString;
  id: UUIDString;
  actorUid: string;
  leadId: UUIDString;
  dealType: DealType;
  propertyId?: UUIDString | null;
  propertyText?: string | null;
  priceMinor: Int64String;
  depositMinor?: Int64String | null;
  expectedCompletion?: DateString | null;
  notes?: string | null;
  responsibleMembershipId: UUIDString;
  metadata: unknown;
  changeLead?: boolean;
  leadFrom?: LeadStatus | null;
  leadTo?: LeadStatus | null;
  leadPipelineId?: UUIDString | null;
  leadStageId?: UUIDString | null;
  leadPreviousStageId?: UUIDString | null;
  leadMetadata?: unknown | null;
  notify?: boolean;
  notifyMembershipId?: UUIDString | null;
  noticeTitle?: string;
  noticeBody?: string;
}

export interface DealAgentsData {
  actor?: {
    id: UUIDString;
    role: MembershipRole;
  };
  members: ({
    id: UUIDString;
    role: MembershipRole;
    email: string;
    userProfile?: {
      displayName: string;
    };
  })[];
}

export interface DealAgentsVariables {
  organizationId: UUIDString;
  actorUid: string;
}

export interface DealBoardData {
  actor?: {
    id: UUIDString;
    role: MembershipRole;
  };
  open: ({
    id: UUIDString;
    dealType: DealType;
    status: DealStatus;
    stage: DealStage;
    stageChangedAt: TimestampString;
    leadId: UUIDString;
    lead: {
      id: UUIDString;
      fullName: string;
    };
    propertyId?: UUIDString | null;
    property?: {
      id: UUIDString;
      propertyReference: string;
      unitNumber?: string | null;
      community?: string | null;
      project?: {
        projectName: string;
      };
    };
    propertyText?: string | null;
    priceMinor: Int64String;
    currency: string;
    expectedCompletion?: DateString | null;
    responsibleMembershipId: UUIDString;
    responsibleMembership: {
      id: UUIDString;
      email: string;
      userProfile?: {
        displayName: string;
      };
    };
    winRequestedAt?: TimestampString | null;
    closedAt?: TimestampString | null;
    updatedAt: TimestampString;
    revision: number;
  })[];
  won: ({
    id: UUIDString;
    dealType: DealType;
    status: DealStatus;
    stage: DealStage;
    stageChangedAt: TimestampString;
    leadId: UUIDString;
    lead: {
      id: UUIDString;
      fullName: string;
    };
    propertyId?: UUIDString | null;
    property?: {
      id: UUIDString;
      propertyReference: string;
      unitNumber?: string | null;
      community?: string | null;
      project?: {
        projectName: string;
      };
    };
    propertyText?: string | null;
    priceMinor: Int64String;
    currency: string;
    expectedCompletion?: DateString | null;
    responsibleMembershipId: UUIDString;
    responsibleMembership: {
      id: UUIDString;
      email: string;
      userProfile?: {
        displayName: string;
      };
    };
    winRequestedAt?: TimestampString | null;
    closedAt?: TimestampString | null;
    updatedAt: TimestampString;
    revision: number;
  })[];
}

export interface DealBoardVariables {
  organizationId: UUIDString;
  actorUid: string;
  dealType: DealType;
  responsibleMembershipId?: UUIDString | null;
  search?: string;
  wonSince: TimestampString;
}

export interface DealChecklistData {
  actor?: {
    id: UUIDString;
    role: MembershipRole;
  };
  deal?: {
    status: DealStatus;
  };
  received: ({
    item: string;
  })[];
  marks: ({
    item: string;
    reason: string;
    createdAt: TimestampString;
    markedBy: {
      displayName: string;
    };
  })[];
}

export interface DealChecklistMark_Key {
  organizationId: UUIDString;
  id: UUIDString;
  __typename?: 'DealChecklistMark_Key';
}

export interface DealChecklistVariables {
  organizationId: UUIDString;
  actorUid: string;
  dealId: UUIDString;
}

export interface DealDocument_Key {
  organizationId: UUIDString;
  id: UUIDString;
  __typename?: 'DealDocument_Key';
}

export interface DealDocumentsData {
  actor?: {
    id: UUIDString;
    role: MembershipRole;
  };
  deal?: {
    status: DealStatus;
  };
  documents: ({
    id: UUIDString;
    item: string;
    label?: string | null;
    identity: boolean;
    fileName: string;
    contentType: string;
    byteSize: number;
    status: DealDocumentStatus;
    createdAt: TimestampString;
    uploadedByUid: string;
    uploadedBy: {
      displayName: string;
    };
  })[];
}

export interface DealDocumentsVariables {
  organizationId: UUIDString;
  actorUid: string;
  dealId: UUIDString;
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

export interface DealFeesData {
  actor?: {
    id: UUIDString;
    role: MembershipRole;
  };
  deal?: {
    id: UUIDString;
    priceMinor: Int64String;
    revision: number;
    status: DealStatus;
    responsibleMembershipId: UUIDString;
  };
  fees: ({
    id: UUIDString;
    payer: DealFeePayer;
    rateBps?: number | null;
    baseMinor: Int64String;
    amountMinor: Int64String;
    vatBps: number;
    vatMinor: Int64String;
    partnerName?: string | null;
    partnerBps: number;
    partnerMinor: Int64String;
    agentsMinor: Int64String;
    agencyMinor: Int64String;
    status: DealFeeStatus;
    invoiceReference?: string | null;
    invoicedOn?: DateString | null;
    receivedOn?: DateString | null;
    revision: number;
    createdAt: TimestampString;
    shares: ({
      id: UUIDString;
      membershipId: UUIDString;
      membership: {
        id: UUIDString;
        email: string;
        userProfile?: {
          displayName: string;
        };
      };
      shareBps: number;
      amountMinor: Int64String;
      status: DealShareStatus;
      paidOn?: DateString | null;
    })[];
  })[];
  settings?: {
    vatRegistered: boolean;
  };
  defaults: ({
    membershipId: UUIDString;
    shareBps: number;
  })[];
  changes: ({
    id: UUIDString;
    metadata?: unknown | null;
    createdAt: TimestampString;
    actor: {
      displayName: string;
    };
  })[];
}

export interface DealFeesVariables {
  organizationId: UUIDString;
  actorUid: string;
  dealId: UUIDString;
}

export interface DealParty_Key {
  organizationId: UUIDString;
  id: UUIDString;
  __typename?: 'DealParty_Key';
}

export interface DealPropertyChoicesData {
  actor?: {
    id: UUIDString;
    role: MembershipRole;
  };
  properties: ({
    id: UUIDString;
    propertyReference: string;
    unitNumber?: string | null;
    community?: string | null;
    inventoryStatus: InventoryStatus;
    marketType: MarketType;
    referencePriceMinor?: Int64String | null;
    project?: {
      projectName: string;
    };
  })[];
}

export interface DealPropertyChoicesVariables {
  organizationId: UUIDString;
  actorUid: string;
  search?: string;
  limit?: number;
}

export interface DealReportCommissionData {
  actor?: {
    id: UUIDString;
    role: MembershipRole;
  };
  commission?: unknown | null;
}

export interface DealReportCommissionVariables {
  organizationId: UUIDString;
  actorUid: string;
  from: TimestampString;
  to: TimestampString;
}

export interface DealReportData {
  actor?: {
    id: UUIDString;
    role: MembershipRole;
  };
  kinds?: unknown[] | null;
  volume?: unknown[] | null;
  reasons?: unknown[] | null;
  agents?: unknown[] | null;
}

export interface DealReportVariables {
  organizationId: UUIDString;
  actorUid: string;
  from: TimestampString;
  to: TimestampString;
  bucket: string;
  timeZone: string;
}

export interface DealShare_Key {
  organizationId: UUIDString;
  id: UUIDString;
  __typename?: 'DealShare_Key';
}

export interface DealSummaryData {
  actor?: {
    id: UUIDString;
    role: MembershipRole;
  };
  kinds?: unknown[] | null;
}

export interface DealSummaryVariables {
  organizationId: UUIDString;
  actorUid: string;
  before: TimestampString;
  from: TimestampString;
  to: TimestampString;
  today: DateString;
  soon: DateString;
}

export interface Deal_Key {
  organizationId: UUIDString;
  id: UUIDString;
  __typename?: 'Deal_Key';
}

export interface DeclineDealWinData {
  changed?: Deal_Key | null;
  dealEvent_insert: DealEvent_Key;
  auditLog_insert: AuditLog_Key;
  notice: InAppNotification_Key;
}

export interface DeclineDealWinVariables {
  organizationId: UUIDString;
  id: UUIDString;
  actorUid: string;
  revision: number;
  note?: string | null;
  notify?: boolean;
  notifyMembershipId?: UUIDString | null;
  noticeTitle?: string;
  noticeBody?: string;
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

export interface DiscardDealDocumentData {
  dealDocument_updateMany: number;
}

export interface DiscardDealDocumentVariables {
  organizationId: UUIDString;
  actorUid: string;
  dealId: UUIDString;
  id: UUIDString;
}

export interface DistributionCursor_Key {
  organizationId: UUIDString;
  ruleId: UUIDString;
  __typename?: 'DistributionCursor_Key';
}

export interface FeedGenerationJob_Key {
  organizationId: UUIDString;
  id: UUIDString;
  __typename?: 'FeedGenerationJob_Key';
}

export interface FinanceFeesData {
  actor?: {
    id: UUIDString;
    role: MembershipRole;
  };
  fees: ({
    id: UUIDString;
    payer: DealFeePayer;
    rateBps?: number | null;
    baseMinor: Int64String;
    amountMinor: Int64String;
    vatBps: number;
    vatMinor: Int64String;
    partnerName?: string | null;
    partnerBps: number;
    partnerMinor: Int64String;
    agentsMinor: Int64String;
    agencyMinor: Int64String;
    status: DealFeeStatus;
    invoiceReference?: string | null;
    invoicedOn?: DateString | null;
    receivedOn?: DateString | null;
    revision: number;
    createdAt: TimestampString;
    deal: {
      id: UUIDString;
      dealType: DealType;
      status: DealStatus;
      priceMinor: Int64String;
      lead: {
        fullName: string;
      };
      propertyText?: string | null;
      property?: {
        propertyReference: string;
        unitNumber?: string | null;
        community?: string | null;
        project?: {
          projectName: string;
        };
      };
    };
    shares: ({
      id: UUIDString;
      membershipId: UUIDString;
      membership: {
        id: UUIDString;
        email: string;
        userProfile?: {
          displayName: string;
        };
      };
      shareBps: number;
      amountMinor: Int64String;
      status: DealShareStatus;
      paidOn?: DateString | null;
    })[];
  })[];
}

export interface FinanceFeesVariables {
  organizationId: UUIDString;
  actorUid: string;
  status?: DealFeeStatus | null;
  membershipId?: UUIDString | null;
  everyoneIn: UUIDString;
  from?: DateString | null;
  to?: DateString | null;
  limit?: number;
  offset?: number;
}

export interface FinanceTotalsData {
  actor?: {
    id: UUIDString;
    role: MembershipRole;
  };
  fees: ({
    status: DealFeeStatus;
    count: number;
    amount?: Int64String | null;
    vat?: Int64String | null;
    partner?: Int64String | null;
    agents?: Int64String | null;
    agency?: Int64String | null;
  })[];
  shares: ({
    status: DealShareStatus;
    amount?: Int64String | null;
  })[];
}

export interface FinanceTotalsVariables {
  organizationId: UUIDString;
  actorUid: string;
  status?: DealFeeStatus | null;
  membershipId?: UUIDString | null;
  everyoneIn: UUIDString;
  from?: DateString | null;
  to?: DateString | null;
}

export interface FinishDealDocumentDeletionData {
  changed?: DealDocument_Key | null;
  dealEvent_insert: DealEvent_Key;
  auditLog_insert: AuditLog_Key;
}

export interface FinishDealDocumentDeletionVariables {
  organizationId: UUIDString;
  actorUid: string;
  dealId: UUIDString;
  id: UUIDString;
}

export interface FloorPlan_Key {
  organizationId: UUIDString;
  id: UUIDString;
  __typename?: 'FloorPlan_Key';
}

export interface GetDealData {
  actor?: {
    id: UUIDString;
    role: MembershipRole;
  };
  deal?: {
    id: UUIDString;
    dealType: DealType;
    status: DealStatus;
    stage: DealStage;
    stageChangedAt: TimestampString;
    leadId: UUIDString;
    lead: {
      id: UUIDString;
      fullName: string;
      status: LeadStatus;
      archivedAt?: TimestampString | null;
      pipelineId?: UUIDString | null;
      pipelineStageId?: UUIDString | null;
      assignedMembershipId?: UUIDString | null;
      assignedMembership?: {
        userProfileUid?: string | null;
      };
      phone?: string | null;
      email?: string | null;
      deals_on_lead: ({
        id: UUIDString;
        status: DealStatus;
      })[];
    };
    propertyId?: UUIDString | null;
    property?: {
      id: UUIDString;
      propertyReference: string;
      unitNumber?: string | null;
      community?: string | null;
      project?: {
        projectName: string;
      };
      inventoryStatus: InventoryStatus;
      archivedAt?: TimestampString | null;
      propertyListings_on_property: ({
        id: UUIDString;
        listingReference: string;
        listingPurpose: ListingPurpose;
        listingStatus: ListingStatus;
        archivedAt?: TimestampString | null;
      })[];
    };
    propertyText?: string | null;
    priceMinor: Int64String;
    currency: string;
    expectedCompletion?: DateString | null;
    responsibleMembershipId: UUIDString;
    responsibleMembership: {
      id: UUIDString;
      email: string;
      userProfile?: {
        displayName: string;
      };
    };
    winRequestedAt?: TimestampString | null;
    closedAt?: TimestampString | null;
    updatedAt: TimestampString;
    revision: number;
    depositMinor?: Int64String | null;
    notes?: string | null;
    propertyHeld: boolean;
    heldListingIds?: UUIDString[] | null;
    leadClosed: boolean;
    lostReason?: string | null;
    createdAt: TimestampString;
    createdBy: {
      displayName: string;
    };
    winRequestedBy?: {
      displayName: string;
    };
    parties: ({
      id: UUIDString;
      role: DealPartyRole;
      name: string;
      company?: string | null;
      phone?: string | null;
      email?: string | null;
    })[];
    events: ({
      id: UUIDString;
      kind: DealEventKind;
      note?: string | null;
      metadata?: unknown | null;
      createdAt: TimestampString;
      actor: {
        displayName: string;
      };
    })[];
  };
  stages: ({
    id: UUIDString;
    pipelineId: UUIDString;
    status: LeadStatus;
  })[];
}

export interface GetDealDocumentData {
  actor?: {
    id: UUIDString;
    role: MembershipRole;
  };
  deal?: {
    status: DealStatus;
  };
  document?: {
    id: UUIDString;
    item: string;
    identity: boolean;
    fileName: string;
    contentType: string;
    storagePath: string;
    status: DealDocumentStatus;
  };
}

export interface GetDealDocumentVariables {
  organizationId: UUIDString;
  actorUid: string;
  dealId: UUIDString;
  id: UUIDString;
}

export interface GetDealVariables {
  organizationId: UUIDString;
  actorUid: string;
  id: UUIDString;
  events?: number;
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

export interface LeadDealsData {
  actor?: {
    id: UUIDString;
    role: MembershipRole;
  };
  lead?: {
    id: UUIDString;
    fullName: string;
    status: LeadStatus;
    archivedAt?: TimestampString | null;
    pipelineId?: UUIDString | null;
    pipelineStageId?: UUIDString | null;
    assignedMembershipId?: UUIDString | null;
    transactionType: TransactionType;
    propertyInterest?: string | null;
    budgetMax?: number | null;
    currency: string;
    property?: {
      id: UUIDString;
      propertyReference: string;
      inventoryStatus: InventoryStatus;
      archivedAt?: TimestampString | null;
      marketType: MarketType;
      referencePriceMinor?: Int64String | null;
      assignedMembership?: {
        userProfileUid?: string | null;
      };
    };
  };
  deals: ({
    id: UUIDString;
    dealType: DealType;
    status: DealStatus;
    stage: DealStage;
    stageChangedAt: TimestampString;
    leadId: UUIDString;
    lead: {
      id: UUIDString;
      fullName: string;
    };
    propertyId?: UUIDString | null;
    property?: {
      id: UUIDString;
      propertyReference: string;
      unitNumber?: string | null;
      community?: string | null;
      project?: {
        projectName: string;
      };
    };
    propertyText?: string | null;
    priceMinor: Int64String;
    currency: string;
    expectedCompletion?: DateString | null;
    responsibleMembershipId: UUIDString;
    responsibleMembership: {
      id: UUIDString;
      email: string;
      userProfile?: {
        displayName: string;
      };
    };
    winRequestedAt?: TimestampString | null;
    closedAt?: TimestampString | null;
    updatedAt: TimestampString;
    revision: number;
  })[];
  stages: ({
    id: UUIDString;
    pipelineId: UUIDString;
    status: LeadStatus;
  })[];
}

export interface LeadDealsVariables {
  organizationId: UUIDString;
  actorUid: string;
  leadId: UUIDString;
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

export interface ListDealsData {
  actor?: {
    id: UUIDString;
    role: MembershipRole;
  };
  deals: ({
    id: UUIDString;
    dealType: DealType;
    status: DealStatus;
    stage: DealStage;
    stageChangedAt: TimestampString;
    leadId: UUIDString;
    lead: {
      id: UUIDString;
      fullName: string;
    };
    propertyId?: UUIDString | null;
    property?: {
      id: UUIDString;
      propertyReference: string;
      unitNumber?: string | null;
      community?: string | null;
      project?: {
        projectName: string;
      };
    };
    propertyText?: string | null;
    priceMinor: Int64String;
    currency: string;
    expectedCompletion?: DateString | null;
    responsibleMembershipId: UUIDString;
    responsibleMembership: {
      id: UUIDString;
      email: string;
      userProfile?: {
        displayName: string;
      };
    };
    winRequestedAt?: TimestampString | null;
    closedAt?: TimestampString | null;
    updatedAt: TimestampString;
    revision: number;
  })[];
  total: ({
    count: number;
  })[];
}

export interface ListDealsVariables {
  organizationId: UUIDString;
  actorUid: string;
  status?: DealStatus | null;
  dealType?: DealType | null;
  stage?: DealStage | null;
  minimumPriceMinor?: Int64String | null;
  maximumPriceMinor?: Int64String | null;
  responsibleMembershipId?: UUIDString | null;
  search?: string;
  expectedFrom?: DateString | null;
  expectedTo?: DateString | null;
  askedSince?: TimestampString | null;
  limit?: number;
  offset?: number;
}

export interface ListingPublication_Key {
  organizationId: UUIDString;
  id: UUIDString;
  __typename?: 'ListingPublication_Key';
}

export interface MailchimpConnection_Key {
  organizationId: UUIDString;
  __typename?: 'MailchimpConnection_Key';
}

export interface MailchimpMember_Key {
  organizationId: UUIDString;
  contactId: UUIDString;
  __typename?: 'MailchimpMember_Key';
}

export interface MarkDealDocumentNeededData {
  gone: number;
  dealEvent_insert: DealEvent_Key;
  auditLog_insert: AuditLog_Key;
}

export interface MarkDealDocumentNeededVariables {
  organizationId: UUIDString;
  actorUid: string;
  dealId: UUIDString;
  item: string;
}

export interface MarkDealDocumentNotNeededData {
  gone: number;
  dealChecklistMark_insert: DealChecklistMark_Key;
  dealEvent_insert: DealEvent_Key;
  auditLog_insert: AuditLog_Key;
}

export interface MarkDealDocumentNotNeededVariables {
  organizationId: UUIDString;
  actorUid: string;
  dealId: UUIDString;
  item: string;
  reason: string;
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

export interface MoveDealData {
  changed?: Deal_Key | null;
  propertyChange?: Property_Key | null;
  propertyActivity: Activity_Key;
  propertyAudit: AuditLog_Key;
  listingChange: number;
  listingAudit1: AuditLog_Key;
  listingEvent1: AutomationEvent_Key;
  listingAudit2: AuditLog_Key;
  listingEvent2: AutomationEvent_Key;
  listingAudit3: AuditLog_Key;
  listingEvent3: AutomationEvent_Key;
  listingAudit4: AuditLog_Key;
  listingEvent4: AutomationEvent_Key;
  leadChange?: Lead_Key | null;
  leadFirstResponse: number;
  leadActivity: Activity_Key;
  leadAudit: AuditLog_Key;
  leadEvent: AutomationEvent_Key;
  dealEvent_insert: DealEvent_Key;
  activity_insert: Activity_Key;
  auditLog_insert: AuditLog_Key;
  dealMovedEvent: AutomationEvent_Key;
  notice: InAppNotification_Key;
}

export interface MoveDealVariables {
  organizationId: UUIDString;
  id: UUIDString;
  actorUid: string;
  revision: number;
  status: DealStatus;
  stage: DealStage;
  propertyHeld: boolean;
  heldListingIds: UUIDString[];
  leadClosed: boolean;
  closedAt?: TimestampString | null;
  lostReason?: string | null;
  kind: DealEventKind;
  action: ActivityKind;
  note?: string | null;
  metadata: unknown;
  leadId: UUIDString;
  changeLead?: boolean;
  leadFrom?: LeadStatus | null;
  leadTo?: LeadStatus | null;
  leadPipelineId?: UUIDString | null;
  leadStageId?: UUIDString | null;
  leadPreviousStageId?: UUIDString | null;
  leadMetadata?: unknown | null;
  changeProperty?: boolean;
  propertyId?: UUIDString | null;
  propertyFrom?: InventoryStatus | null;
  propertyTo?: InventoryStatus | null;
  propertyMetadata?: unknown | null;
  changeListings?: boolean;
  listingIds?: UUIDString[];
  listingFrom?: ListingStatus | null;
  listingTo?: ListingStatus | null;
  listing1?: boolean;
  listing2?: boolean;
  listing3?: boolean;
  listing4?: boolean;
  listingMetadata?: unknown | null;
  listingPayload?: unknown | null;
  notify?: boolean;
  notifyMembershipId?: UUIDString | null;
  noticeTitle?: string;
  noticeBody?: string;
}

export interface MyDealSharesData {
  actor?: {
    id: UUIDString;
    role: MembershipRole;
  };
  shares: ({
    id: UUIDString;
    amountMinor: Int64String;
    status: DealShareStatus;
    paidOn?: DateString | null;
  })[];
}

export interface MyDealSharesVariables {
  organizationId: UUIDString;
  actorUid: string;
  dealId: UUIDString;
}

export interface MySharesData {
  actor?: {
    id: UUIDString;
    role: MembershipRole;
  };
  shares: ({
    id: UUIDString;
    amountMinor: Int64String;
    status: DealShareStatus;
    paidOn?: DateString | null;
    createdAt: TimestampString;
    deal: {
      id: UUIDString;
      dealType: DealType;
      status: DealStatus;
      lead: {
        fullName: string;
      };
      propertyText?: string | null;
      property?: {
        propertyReference: string;
        unitNumber?: string | null;
        community?: string | null;
        project?: {
          projectName: string;
        };
      };
    };
  })[];
  totals: ({
    status: DealShareStatus;
    count: number;
    amount?: Int64String | null;
  })[];
}

export interface MySharesVariables {
  organizationId: UUIDString;
  actorUid: string;
  status?: DealShareStatus | null;
  from?: DateString | null;
  to?: DateString | null;
  limit?: number;
  offset?: number;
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

export interface PropertyDealsData {
  actor?: {
    id: UUIDString;
    role: MembershipRole;
  };
  deals: ({
    id: UUIDString;
    dealType: DealType;
    status: DealStatus;
    stage: DealStage;
    stageChangedAt: TimestampString;
    leadId: UUIDString;
    lead: {
      id: UUIDString;
      fullName: string;
    };
    propertyId?: UUIDString | null;
    property?: {
      id: UUIDString;
      propertyReference: string;
      unitNumber?: string | null;
      community?: string | null;
      project?: {
        projectName: string;
      };
    };
    propertyText?: string | null;
    priceMinor: Int64String;
    currency: string;
    expectedCompletion?: DateString | null;
    responsibleMembershipId: UUIDString;
    responsibleMembership: {
      id: UUIDString;
      email: string;
      userProfile?: {
        displayName: string;
      };
    };
    winRequestedAt?: TimestampString | null;
    closedAt?: TimestampString | null;
    updatedAt: TimestampString;
    revision: number;
  })[];
}

export interface PropertyDealsVariables {
  organizationId: UUIDString;
  actorUid: string;
  propertyId: UUIDString;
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

export interface RateLimitCounter_Key {
  bucketKey: string;
  __typename?: 'RateLimitCounter_Key';
}

export interface RecordDealDocumentOpenedData {
  auditLog_insert: AuditLog_Key;
}

export interface RecordDealDocumentOpenedVariables {
  organizationId: UUIDString;
  actorUid: string;
  dealId: UUIDString;
  id: UUIDString;
}

export interface RemoveDealDocumentData {
  changed?: DealDocument_Key | null;
  dealEvent_insert: DealEvent_Key;
  auditLog_insert: AuditLog_Key;
}

export interface RemoveDealDocumentVariables {
  organizationId: UUIDString;
  actorUid: string;
  dealId: UUIDString;
  id: UUIDString;
}

export interface RemoveDealFeeData {
  dealShare_deleteMany: number;
  dealFee_delete?: DealFee_Key | null;
  auditLog_insert: AuditLog_Key;
}

export interface RemoveDealFeeVariables {
  organizationId: UUIDString;
  actorUid: string;
  dealId: UUIDString;
  id: UUIDString;
  revision: number;
  metadata: unknown;
}

export interface RemoveDealPartyData {
  dealParty_delete?: DealParty_Key | null;
  dealEvent_insert: DealEvent_Key;
  auditLog_insert: AuditLog_Key;
}

export interface RemoveDealPartyVariables {
  organizationId: UUIDString;
  id: UUIDString;
  actorUid: string;
  partyId: UUIDString;
}

export interface RequestDealWinData {
  changed?: Deal_Key | null;
  dealEvent_insert: DealEvent_Key;
  auditLog_insert: AuditLog_Key;
  inAppNotification_insert: InAppNotification_Key;
}

export interface RequestDealWinVariables {
  organizationId: UUIDString;
  id: UUIDString;
  actorUid: string;
  revision: number;
  noticeTitle: string;
  noticeBody: string;
}

export interface RestoreDealDocumentData {
  changed?: DealDocument_Key | null;
  dealEvent_insert: DealEvent_Key;
  auditLog_insert: AuditLog_Key;
}

export interface RestoreDealDocumentVariables {
  organizationId: UUIDString;
  actorUid: string;
  dealId: UUIDString;
  id: UUIDString;
}

export interface SaveAgentCommissionData {
  agentCommissionDefault_upsert: AgentCommissionDefault_Key;
  agentCommissionDefault_deleteMany: number;
  auditLog_insert: AuditLog_Key;
}

export interface SaveAgentCommissionVariables {
  organizationId: UUIDString;
  actorUid: string;
  membershipId: UUIDString;
  shareBps?: number;
  keep: boolean;
}

export interface SaveCommissionSettingsData {
  commissionSettings_upsert: CommissionSettings_Key;
  auditLog_insert: AuditLog_Key;
}

export interface SaveCommissionSettingsVariables {
  organizationId: UUIDString;
  actorUid: string;
  vatRegistered: boolean;
}

export interface ScheduledAutomationJob_Key {
  organizationId: UUIDString;
  id: UUIDString;
  __typename?: 'ScheduledAutomationJob_Key';
}

export interface SetDealFeeStatusData {
  changed?: DealFee_Key | null;
  dealShare_updateMany: number;
  auditLog_insert: AuditLog_Key;
}

export interface SetDealFeeStatusVariables {
  organizationId: UUIDString;
  actorUid: string;
  dealId: UUIDString;
  id: UUIDString;
  revision: number;
  status: DealFeeStatus;
  invoiceReference?: string | null;
  invoicedOn?: DateString | null;
  receivedOn?: DateString | null;
  shareStatus: DealShareStatus;
  metadata: unknown;
}

export interface SetDealShareStatusData {
  fee?: DealFee_Key | null;
  changed?: DealShare_Key | null;
  auditLog_insert: AuditLog_Key;
  notice: InAppNotification_Key;
}

export interface SetDealShareStatusVariables {
  organizationId: UUIDString;
  actorUid: string;
  dealId: UUIDString;
  feeId: UUIDString;
  feeRevision: number;
  id: UUIDString;
  from: DealShareStatus;
  to: DealShareStatus;
  paidOn?: DateString | null;
  metadata: unknown;
  notify?: boolean;
  notifyMembershipId?: UUIDString | null;
  noticeTitle?: string;
  noticeBody?: string;
}

export interface StartDealDocumentDeletionData {
  changed?: DealDocument_Key | null;
  auditLog_insert: AuditLog_Key;
}

export interface StartDealDocumentDeletionVariables {
  organizationId: UUIDString;
  actorUid: string;
  dealId: UUIDString;
  id: UUIDString;
  reason: string;
}

export interface UpdateDealFeeData {
  changed?: DealFee_Key | null;
  dealShare_deleteMany: number;
  added1: DealShare_Key;
  added2: DealShare_Key;
  added3: DealShare_Key;
  added4: DealShare_Key;
  auditLog_insert: AuditLog_Key;
}

export interface UpdateDealFeeVariables {
  organizationId: UUIDString;
  actorUid: string;
  revision: number;
  dealId: UUIDString;
  id: UUIDString;
  dealRevision: number;
  payer: DealFeePayer;
  rateBps?: number | null;
  baseMinor: Int64String;
  amountMinor: Int64String;
  vatBps: number;
  vatMinor: Int64String;
  partnerName?: string | null;
  partnerBps: number;
  partnerMinor: Int64String;
  agentsMinor: Int64String;
  agencyMinor: Int64String;
  memberIds: UUIDString[];
  shareStatus?: DealShareStatus;
  metadata: unknown;
  share1?: boolean;
  member1?: UUIDString;
  bps1?: number;
  amount1?: Int64String;
  share2?: boolean;
  member2?: UUIDString;
  bps2?: number;
  amount2?: Int64String;
  share3?: boolean;
  member3?: UUIDString;
  bps3?: number;
  amount3?: Int64String;
  share4?: boolean;
  member4?: UUIDString;
  bps4?: number;
  amount4?: Int64String;
}

export interface UpdateDealTermsData {
  changed?: Deal_Key | null;
  dealEvent_insert: DealEvent_Key;
  auditLog_insert: AuditLog_Key;
}

export interface UpdateDealTermsVariables {
  organizationId: UUIDString;
  id: UUIDString;
  actorUid: string;
  revision: number;
  dealType: DealType;
  propertyId?: UUIDString | null;
  propertyText?: string | null;
  priceMinor: Int64String;
  depositMinor?: Int64String | null;
  expectedCompletion?: DateString | null;
  notes?: string | null;
  metadata: unknown;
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

/** Generated Node Admin SDK operation action function for the 'DealFees' Query. Allow users to execute without passing in DataConnect. */
export function dealFees(dc: DataConnect, vars: DealFeesVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<DealFeesData>>;
/** Generated Node Admin SDK operation action function for the 'DealFees' Query. Allow users to pass in custom DataConnect instances. */
export function dealFees(vars: DealFeesVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<DealFeesData>>;

/** Generated Node Admin SDK operation action function for the 'MyDealShares' Query. Allow users to execute without passing in DataConnect. */
export function myDealShares(dc: DataConnect, vars: MyDealSharesVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<MyDealSharesData>>;
/** Generated Node Admin SDK operation action function for the 'MyDealShares' Query. Allow users to pass in custom DataConnect instances. */
export function myDealShares(vars: MyDealSharesVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<MyDealSharesData>>;

/** Generated Node Admin SDK operation action function for the 'FinanceFees' Query. Allow users to execute without passing in DataConnect. */
export function financeFees(dc: DataConnect, vars: FinanceFeesVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<FinanceFeesData>>;
/** Generated Node Admin SDK operation action function for the 'FinanceFees' Query. Allow users to pass in custom DataConnect instances. */
export function financeFees(vars: FinanceFeesVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<FinanceFeesData>>;

/** Generated Node Admin SDK operation action function for the 'FinanceTotals' Query. Allow users to execute without passing in DataConnect. */
export function financeTotals(dc: DataConnect, vars: FinanceTotalsVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<FinanceTotalsData>>;
/** Generated Node Admin SDK operation action function for the 'FinanceTotals' Query. Allow users to pass in custom DataConnect instances. */
export function financeTotals(vars: FinanceTotalsVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<FinanceTotalsData>>;

/** Generated Node Admin SDK operation action function for the 'MyShares' Query. Allow users to execute without passing in DataConnect. */
export function myShares(dc: DataConnect, vars: MySharesVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<MySharesData>>;
/** Generated Node Admin SDK operation action function for the 'MyShares' Query. Allow users to pass in custom DataConnect instances. */
export function myShares(vars: MySharesVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<MySharesData>>;

/** Generated Node Admin SDK operation action function for the 'CommissionSetup' Query. Allow users to execute without passing in DataConnect. */
export function commissionSetup(dc: DataConnect, vars: CommissionSetupVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<CommissionSetupData>>;
/** Generated Node Admin SDK operation action function for the 'CommissionSetup' Query. Allow users to pass in custom DataConnect instances. */
export function commissionSetup(vars: CommissionSetupVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<CommissionSetupData>>;

/** Generated Node Admin SDK operation action function for the 'SaveCommissionSettings' Mutation. Allow users to execute without passing in DataConnect. */
export function saveCommissionSettings(dc: DataConnect, vars: SaveCommissionSettingsVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<SaveCommissionSettingsData>>;
/** Generated Node Admin SDK operation action function for the 'SaveCommissionSettings' Mutation. Allow users to pass in custom DataConnect instances. */
export function saveCommissionSettings(vars: SaveCommissionSettingsVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<SaveCommissionSettingsData>>;

/** Generated Node Admin SDK operation action function for the 'SaveAgentCommission' Mutation. Allow users to execute without passing in DataConnect. */
export function saveAgentCommission(dc: DataConnect, vars: SaveAgentCommissionVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<SaveAgentCommissionData>>;
/** Generated Node Admin SDK operation action function for the 'SaveAgentCommission' Mutation. Allow users to pass in custom DataConnect instances. */
export function saveAgentCommission(vars: SaveAgentCommissionVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<SaveAgentCommissionData>>;

/** Generated Node Admin SDK operation action function for the 'CreateDealFee' Mutation. Allow users to execute without passing in DataConnect. */
export function createDealFee(dc: DataConnect, vars: CreateDealFeeVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<CreateDealFeeData>>;
/** Generated Node Admin SDK operation action function for the 'CreateDealFee' Mutation. Allow users to pass in custom DataConnect instances. */
export function createDealFee(vars: CreateDealFeeVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<CreateDealFeeData>>;

/** Generated Node Admin SDK operation action function for the 'UpdateDealFee' Mutation. Allow users to execute without passing in DataConnect. */
export function updateDealFee(dc: DataConnect, vars: UpdateDealFeeVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<UpdateDealFeeData>>;
/** Generated Node Admin SDK operation action function for the 'UpdateDealFee' Mutation. Allow users to pass in custom DataConnect instances. */
export function updateDealFee(vars: UpdateDealFeeVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<UpdateDealFeeData>>;

/** Generated Node Admin SDK operation action function for the 'RemoveDealFee' Mutation. Allow users to execute without passing in DataConnect. */
export function removeDealFee(dc: DataConnect, vars: RemoveDealFeeVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<RemoveDealFeeData>>;
/** Generated Node Admin SDK operation action function for the 'RemoveDealFee' Mutation. Allow users to pass in custom DataConnect instances. */
export function removeDealFee(vars: RemoveDealFeeVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<RemoveDealFeeData>>;

/** Generated Node Admin SDK operation action function for the 'SetDealFeeStatus' Mutation. Allow users to execute without passing in DataConnect. */
export function setDealFeeStatus(dc: DataConnect, vars: SetDealFeeStatusVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<SetDealFeeStatusData>>;
/** Generated Node Admin SDK operation action function for the 'SetDealFeeStatus' Mutation. Allow users to pass in custom DataConnect instances. */
export function setDealFeeStatus(vars: SetDealFeeStatusVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<SetDealFeeStatusData>>;

/** Generated Node Admin SDK operation action function for the 'SetDealShareStatus' Mutation. Allow users to execute without passing in DataConnect. */
export function setDealShareStatus(dc: DataConnect, vars: SetDealShareStatusVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<SetDealShareStatusData>>;
/** Generated Node Admin SDK operation action function for the 'SetDealShareStatus' Mutation. Allow users to pass in custom DataConnect instances. */
export function setDealShareStatus(vars: SetDealShareStatusVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<SetDealShareStatusData>>;

/** Generated Node Admin SDK operation action function for the 'DealBoard' Query. Allow users to execute without passing in DataConnect. */
export function dealBoard(dc: DataConnect, vars: DealBoardVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<DealBoardData>>;
/** Generated Node Admin SDK operation action function for the 'DealBoard' Query. Allow users to pass in custom DataConnect instances. */
export function dealBoard(vars: DealBoardVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<DealBoardData>>;

/** Generated Node Admin SDK operation action function for the 'ListDeals' Query. Allow users to execute without passing in DataConnect. */
export function listDeals(dc: DataConnect, vars: ListDealsVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<ListDealsData>>;
/** Generated Node Admin SDK operation action function for the 'ListDeals' Query. Allow users to pass in custom DataConnect instances. */
export function listDeals(vars: ListDealsVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<ListDealsData>>;

/** Generated Node Admin SDK operation action function for the 'DealAgents' Query. Allow users to execute without passing in DataConnect. */
export function dealAgents(dc: DataConnect, vars: DealAgentsVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<DealAgentsData>>;
/** Generated Node Admin SDK operation action function for the 'DealAgents' Query. Allow users to pass in custom DataConnect instances. */
export function dealAgents(vars: DealAgentsVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<DealAgentsData>>;

/** Generated Node Admin SDK operation action function for the 'GetDeal' Query. Allow users to execute without passing in DataConnect. */
export function getDeal(dc: DataConnect, vars: GetDealVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<GetDealData>>;
/** Generated Node Admin SDK operation action function for the 'GetDeal' Query. Allow users to pass in custom DataConnect instances. */
export function getDeal(vars: GetDealVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<GetDealData>>;

/** Generated Node Admin SDK operation action function for the 'LeadDeals' Query. Allow users to execute without passing in DataConnect. */
export function leadDeals(dc: DataConnect, vars: LeadDealsVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<LeadDealsData>>;
/** Generated Node Admin SDK operation action function for the 'LeadDeals' Query. Allow users to pass in custom DataConnect instances. */
export function leadDeals(vars: LeadDealsVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<LeadDealsData>>;

/** Generated Node Admin SDK operation action function for the 'PropertyDeals' Query. Allow users to execute without passing in DataConnect. */
export function propertyDeals(dc: DataConnect, vars: PropertyDealsVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<PropertyDealsData>>;
/** Generated Node Admin SDK operation action function for the 'PropertyDeals' Query. Allow users to pass in custom DataConnect instances. */
export function propertyDeals(vars: PropertyDealsVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<PropertyDealsData>>;

/** Generated Node Admin SDK operation action function for the 'DealPropertyChoices' Query. Allow users to execute without passing in DataConnect. */
export function dealPropertyChoices(dc: DataConnect, vars: DealPropertyChoicesVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<DealPropertyChoicesData>>;
/** Generated Node Admin SDK operation action function for the 'DealPropertyChoices' Query. Allow users to pass in custom DataConnect instances. */
export function dealPropertyChoices(vars: DealPropertyChoicesVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<DealPropertyChoicesData>>;

/** Generated Node Admin SDK operation action function for the 'CreateDeal' Mutation. Allow users to execute without passing in DataConnect. */
export function createDeal(dc: DataConnect, vars: CreateDealVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<CreateDealData>>;
/** Generated Node Admin SDK operation action function for the 'CreateDeal' Mutation. Allow users to pass in custom DataConnect instances. */
export function createDeal(vars: CreateDealVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<CreateDealData>>;

/** Generated Node Admin SDK operation action function for the 'UpdateDealTerms' Mutation. Allow users to execute without passing in DataConnect. */
export function updateDealTerms(dc: DataConnect, vars: UpdateDealTermsVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<UpdateDealTermsData>>;
/** Generated Node Admin SDK operation action function for the 'UpdateDealTerms' Mutation. Allow users to pass in custom DataConnect instances. */
export function updateDealTerms(vars: UpdateDealTermsVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<UpdateDealTermsData>>;

/** Generated Node Admin SDK operation action function for the 'MoveDeal' Mutation. Allow users to execute without passing in DataConnect. */
export function moveDeal(dc: DataConnect, vars: MoveDealVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<MoveDealData>>;
/** Generated Node Admin SDK operation action function for the 'MoveDeal' Mutation. Allow users to pass in custom DataConnect instances. */
export function moveDeal(vars: MoveDealVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<MoveDealData>>;

/** Generated Node Admin SDK operation action function for the 'RequestDealWin' Mutation. Allow users to execute without passing in DataConnect. */
export function requestDealWin(dc: DataConnect, vars: RequestDealWinVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<RequestDealWinData>>;
/** Generated Node Admin SDK operation action function for the 'RequestDealWin' Mutation. Allow users to pass in custom DataConnect instances. */
export function requestDealWin(vars: RequestDealWinVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<RequestDealWinData>>;

/** Generated Node Admin SDK operation action function for the 'DeclineDealWin' Mutation. Allow users to execute without passing in DataConnect. */
export function declineDealWin(dc: DataConnect, vars: DeclineDealWinVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<DeclineDealWinData>>;
/** Generated Node Admin SDK operation action function for the 'DeclineDealWin' Mutation. Allow users to pass in custom DataConnect instances. */
export function declineDealWin(vars: DeclineDealWinVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<DeclineDealWinData>>;

/** Generated Node Admin SDK operation action function for the 'ChangeDealAgent' Mutation. Allow users to execute without passing in DataConnect. */
export function changeDealAgent(dc: DataConnect, vars: ChangeDealAgentVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<ChangeDealAgentData>>;
/** Generated Node Admin SDK operation action function for the 'ChangeDealAgent' Mutation. Allow users to pass in custom DataConnect instances. */
export function changeDealAgent(vars: ChangeDealAgentVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<ChangeDealAgentData>>;

/** Generated Node Admin SDK operation action function for the 'AddDealParty' Mutation. Allow users to execute without passing in DataConnect. */
export function addDealParty(dc: DataConnect, vars: AddDealPartyVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<AddDealPartyData>>;
/** Generated Node Admin SDK operation action function for the 'AddDealParty' Mutation. Allow users to pass in custom DataConnect instances. */
export function addDealParty(vars: AddDealPartyVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<AddDealPartyData>>;

/** Generated Node Admin SDK operation action function for the 'RemoveDealParty' Mutation. Allow users to execute without passing in DataConnect. */
export function removeDealParty(dc: DataConnect, vars: RemoveDealPartyVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<RemoveDealPartyData>>;
/** Generated Node Admin SDK operation action function for the 'RemoveDealParty' Mutation. Allow users to pass in custom DataConnect instances. */
export function removeDealParty(vars: RemoveDealPartyVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<RemoveDealPartyData>>;

/** Generated Node Admin SDK operation action function for the 'AddDealNote' Mutation. Allow users to execute without passing in DataConnect. */
export function addDealNote(dc: DataConnect, vars: AddDealNoteVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<AddDealNoteData>>;
/** Generated Node Admin SDK operation action function for the 'AddDealNote' Mutation. Allow users to pass in custom DataConnect instances. */
export function addDealNote(vars: AddDealNoteVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<AddDealNoteData>>;

/** Generated Node Admin SDK operation action function for the 'DealChecklist' Query. Allow users to execute without passing in DataConnect. */
export function dealChecklist(dc: DataConnect, vars: DealChecklistVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<DealChecklistData>>;
/** Generated Node Admin SDK operation action function for the 'DealChecklist' Query. Allow users to pass in custom DataConnect instances. */
export function dealChecklist(vars: DealChecklistVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<DealChecklistData>>;

/** Generated Node Admin SDK operation action function for the 'DealDocuments' Query. Allow users to execute without passing in DataConnect. */
export function dealDocuments(dc: DataConnect, vars: DealDocumentsVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<DealDocumentsData>>;
/** Generated Node Admin SDK operation action function for the 'DealDocuments' Query. Allow users to pass in custom DataConnect instances. */
export function dealDocuments(vars: DealDocumentsVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<DealDocumentsData>>;

/** Generated Node Admin SDK operation action function for the 'GetDealDocument' Query. Allow users to execute without passing in DataConnect. */
export function getDealDocument(dc: DataConnect, vars: GetDealDocumentVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<GetDealDocumentData>>;
/** Generated Node Admin SDK operation action function for the 'GetDealDocument' Query. Allow users to pass in custom DataConnect instances. */
export function getDealDocument(vars: GetDealDocumentVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<GetDealDocumentData>>;

/** Generated Node Admin SDK operation action function for the 'CreateDealDocument' Mutation. Allow users to execute without passing in DataConnect. */
export function createDealDocument(dc: DataConnect, vars: CreateDealDocumentVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<CreateDealDocumentData>>;
/** Generated Node Admin SDK operation action function for the 'CreateDealDocument' Mutation. Allow users to pass in custom DataConnect instances. */
export function createDealDocument(vars: CreateDealDocumentVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<CreateDealDocumentData>>;

/** Generated Node Admin SDK operation action function for the 'ActivateDealDocument' Mutation. Allow users to execute without passing in DataConnect. */
export function activateDealDocument(dc: DataConnect, vars: ActivateDealDocumentVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<ActivateDealDocumentData>>;
/** Generated Node Admin SDK operation action function for the 'ActivateDealDocument' Mutation. Allow users to pass in custom DataConnect instances. */
export function activateDealDocument(vars: ActivateDealDocumentVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<ActivateDealDocumentData>>;

/** Generated Node Admin SDK operation action function for the 'DiscardDealDocument' Mutation. Allow users to execute without passing in DataConnect. */
export function discardDealDocument(dc: DataConnect, vars: DiscardDealDocumentVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<DiscardDealDocumentData>>;
/** Generated Node Admin SDK operation action function for the 'DiscardDealDocument' Mutation. Allow users to pass in custom DataConnect instances. */
export function discardDealDocument(vars: DiscardDealDocumentVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<DiscardDealDocumentData>>;

/** Generated Node Admin SDK operation action function for the 'RecordDealDocumentOpened' Mutation. Allow users to execute without passing in DataConnect. */
export function recordDealDocumentOpened(dc: DataConnect, vars: RecordDealDocumentOpenedVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<RecordDealDocumentOpenedData>>;
/** Generated Node Admin SDK operation action function for the 'RecordDealDocumentOpened' Mutation. Allow users to pass in custom DataConnect instances. */
export function recordDealDocumentOpened(vars: RecordDealDocumentOpenedVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<RecordDealDocumentOpenedData>>;

/** Generated Node Admin SDK operation action function for the 'RemoveDealDocument' Mutation. Allow users to execute without passing in DataConnect. */
export function removeDealDocument(dc: DataConnect, vars: RemoveDealDocumentVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<RemoveDealDocumentData>>;
/** Generated Node Admin SDK operation action function for the 'RemoveDealDocument' Mutation. Allow users to pass in custom DataConnect instances. */
export function removeDealDocument(vars: RemoveDealDocumentVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<RemoveDealDocumentData>>;

/** Generated Node Admin SDK operation action function for the 'RestoreDealDocument' Mutation. Allow users to execute without passing in DataConnect. */
export function restoreDealDocument(dc: DataConnect, vars: RestoreDealDocumentVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<RestoreDealDocumentData>>;
/** Generated Node Admin SDK operation action function for the 'RestoreDealDocument' Mutation. Allow users to pass in custom DataConnect instances. */
export function restoreDealDocument(vars: RestoreDealDocumentVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<RestoreDealDocumentData>>;

/** Generated Node Admin SDK operation action function for the 'StartDealDocumentDeletion' Mutation. Allow users to execute without passing in DataConnect. */
export function startDealDocumentDeletion(dc: DataConnect, vars: StartDealDocumentDeletionVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<StartDealDocumentDeletionData>>;
/** Generated Node Admin SDK operation action function for the 'StartDealDocumentDeletion' Mutation. Allow users to pass in custom DataConnect instances. */
export function startDealDocumentDeletion(vars: StartDealDocumentDeletionVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<StartDealDocumentDeletionData>>;

/** Generated Node Admin SDK operation action function for the 'FinishDealDocumentDeletion' Mutation. Allow users to execute without passing in DataConnect. */
export function finishDealDocumentDeletion(dc: DataConnect, vars: FinishDealDocumentDeletionVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<FinishDealDocumentDeletionData>>;
/** Generated Node Admin SDK operation action function for the 'FinishDealDocumentDeletion' Mutation. Allow users to pass in custom DataConnect instances. */
export function finishDealDocumentDeletion(vars: FinishDealDocumentDeletionVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<FinishDealDocumentDeletionData>>;

/** Generated Node Admin SDK operation action function for the 'MarkDealDocumentNotNeeded' Mutation. Allow users to execute without passing in DataConnect. */
export function markDealDocumentNotNeeded(dc: DataConnect, vars: MarkDealDocumentNotNeededVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<MarkDealDocumentNotNeededData>>;
/** Generated Node Admin SDK operation action function for the 'MarkDealDocumentNotNeeded' Mutation. Allow users to pass in custom DataConnect instances. */
export function markDealDocumentNotNeeded(vars: MarkDealDocumentNotNeededVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<MarkDealDocumentNotNeededData>>;

/** Generated Node Admin SDK operation action function for the 'MarkDealDocumentNeeded' Mutation. Allow users to execute without passing in DataConnect. */
export function markDealDocumentNeeded(dc: DataConnect, vars: MarkDealDocumentNeededVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<MarkDealDocumentNeededData>>;
/** Generated Node Admin SDK operation action function for the 'MarkDealDocumentNeeded' Mutation. Allow users to pass in custom DataConnect instances. */
export function markDealDocumentNeeded(vars: MarkDealDocumentNeededVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<MarkDealDocumentNeededData>>;

/** Generated Node Admin SDK operation action function for the 'DealSummary' Query. Allow users to execute without passing in DataConnect. */
export function dealSummary(dc: DataConnect, vars: DealSummaryVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<DealSummaryData>>;
/** Generated Node Admin SDK operation action function for the 'DealSummary' Query. Allow users to pass in custom DataConnect instances. */
export function dealSummary(vars: DealSummaryVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<DealSummaryData>>;

/** Generated Node Admin SDK operation action function for the 'DealReport' Query. Allow users to execute without passing in DataConnect. */
export function dealReport(dc: DataConnect, vars: DealReportVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<DealReportData>>;
/** Generated Node Admin SDK operation action function for the 'DealReport' Query. Allow users to pass in custom DataConnect instances. */
export function dealReport(vars: DealReportVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<DealReportData>>;

/** Generated Node Admin SDK operation action function for the 'DealReportCommission' Query. Allow users to execute without passing in DataConnect. */
export function dealReportCommission(dc: DataConnect, vars: DealReportCommissionVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<DealReportCommissionData>>;
/** Generated Node Admin SDK operation action function for the 'DealReportCommission' Query. Allow users to pass in custom DataConnect instances. */
export function dealReportCommission(vars: DealReportCommissionVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<DealReportCommissionData>>;

/** Generated Node Admin SDK operation action function for the 'CampaignDeals' Query. Allow users to execute without passing in DataConnect. */
export function campaignDeals(dc: DataConnect, vars: CampaignDealsVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<CampaignDealsData>>;
/** Generated Node Admin SDK operation action function for the 'CampaignDeals' Query. Allow users to pass in custom DataConnect instances. */
export function campaignDeals(vars: CampaignDealsVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<CampaignDealsData>>;

