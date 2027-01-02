import { ConnectorConfig, DataConnect, OperationOptions, ExecuteOperationResponse } from 'firebase-admin/data-connect';

export const connectorConfig: ConnectorConfig;

export type TimestampString = string;
export type UUIDString = string;
export type Int64String = string;
export type DateString = string;

export enum LeadPropertyViewingConfirmation {
  PENDING = "PENDING",
  CONFIRMED = "CONFIRMED",
  DECLINED = "DECLINED",
}
export enum LeadPropertyViewingStatus {
  SCHEDULED = "SCHEDULED",
  COMPLETED = "COMPLETED",
  CANCELLED = "CANCELLED",
}
export enum MeetingStatus {
  SCHEDULED = "SCHEDULED",
  COMPLETED = "COMPLETED",
  CANCELLED = "CANCELLED",
  NO_SHOW = "NO_SHOW",
}
export enum MembershipRole {
  OWNER = "OWNER",
  ADMIN = "ADMIN",
  MANAGER = "MANAGER",
  AGENT = "AGENT",
}
export enum VideoCallKind {
  TEAM = "TEAM",
  CLIENT = "CLIENT",
}
export enum VideoCallStatus {
  SCHEDULED = "SCHEDULED",
  LIVE = "LIVE",
  ENDED = "ENDED",
  CANCELLED = "CANCELLED",
}
export enum ViewingRequestStatus {
  OPEN = "OPEN",
  REQUESTED = "REQUESTED",
  OFFERED = "OFFERED",
  DECLINED = "DECLINED",
  CONFIRMED = "CONFIRMED",
  CANCELLED = "CANCELLED",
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

export interface AddCalendarBlockData {
  block: CalendarBlock_Key;
}

export interface AddCalendarBlockVariables {
  organizationId: UUIDString;
  actorUid: string;
  title?: string | null;
  startsAt: TimestampString;
  endsAt: TimestampString;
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

export interface BookingBusyTimesData {
  viewings: ({
    scheduledAt: TimestampString;
    durationMinutes?: number | null;
  })[];
  meetings: ({
    startsAt: TimestampString;
    endsAt: TimestampString;
  })[];
  videoCalls: ({
    startsAt: TimestampString;
    durationMinutes: number;
  })[];
  blocks: ({
    startsAt: TimestampString;
    endsAt: TimestampString;
  })[];
  held: ({
    startsAt?: TimestampString | null;
    durationMinutes: number;
  })[];
  hours?: {
    week: unknown;
  };
}

export interface BookingBusyTimesVariables {
  organizationId: UUIDString;
  membershipId: UUIDString;
  propertyId: UUIDString;
  id: UUIDString;
  viewingId: UUIDString;
  from: TimestampString;
  to: TimestampString;
  viewingsFrom: TimestampString;
  callsFrom: TimestampString;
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

export interface CalendarPeriodData {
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
  viewings: ({
    id: UUIDString;
    leadId: UUIDString;
    lead: {
      fullName: string;
      assignedMembership?: {
        userProfileUid?: string | null;
      };
    };
    propertyId: UUIDString;
    property: {
      propertyReference: string;
      community?: string | null;
      project?: {
        projectName: string;
      };
      assignedMembership?: {
        userProfileUid?: string | null;
      };
    };
    scheduledAt: TimestampString;
    durationMinutes?: number | null;
    status: LeadPropertyViewingStatus;
    customerConfirmation: LeadPropertyViewingConfirmation;
    viewingNotes?: string | null;
    assignedMembershipId?: UUIDString | null;
    updatedAt: TimestampString;
  })[];
  meetings: ({
    id: UUIDString;
    title: string;
    startsAt: TimestampString;
    endsAt: TimestampString;
    status: MeetingStatus;
    organizerMembershipId: UUIDString;
    lead?: {
      fullName: string;
    };
    contact?: {
      fullName: string;
    };
    attendees: ({
      membershipId: UUIDString;
    })[];
  })[];
  videoCalls: ({
    id: UUIDString;
    kind: VideoCallKind;
    title: string;
    startsAt: TimestampString;
    durationMinutes: number;
    status: VideoCallStatus;
    hostMembershipId: UUIDString;
    lead?: {
      fullName: string;
    };
    contact?: {
      fullName: string;
    };
    invitees: ({
      membershipId: UUIDString;
    })[];
  })[];
  ownBlocks: ({
    id: UUIDString;
    membershipId: UUIDString;
    title?: string | null;
    startsAt: TimestampString;
    endsAt: TimestampString;
  })[];
  busyBlocks: ({
    membershipId: UUIDString;
    startsAt: TimestampString;
    endsAt: TimestampString;
  })[];
  hours: ({
    membershipId: UUIDString;
    week: unknown;
  })[];
  followUps: ({
    id: UUIDString;
    title: string;
    dueAt: TimestampString;
    leadId: UUIDString;
    lead: {
      fullName: string;
    };
  })[];
  workTasks: ({
    id: UUIDString;
    title: string;
    dueAt: TimestampString;
    dealId?: UUIDString | null;
    listingId?: UUIDString | null;
    leadId?: UUIDString | null;
  })[];
}

export interface CalendarPeriodVariables {
  organizationId: UUIDString;
  actorUid: string;
  membershipIds: UUIDString[];
  from: TimestampString;
  to: TimestampString;
  viewingsFrom: TimestampString;
  callsFrom: TimestampString;
  limit?: number;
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

export interface CloseViewingRequestByClientData {
  request?: ViewingRequest_Key | null;
  viewing?: LeadPropertyViewing_Key | null;
  notice: InAppNotification_Key;
  activity_insert: Activity_Key;
  auditLog_insert: AuditLog_Key;
}

export interface CloseViewingRequestByClientVariables {
  organizationId: UUIDString;
  id: UUIDString;
  version: number;
  expectedUpdatedAt: TimestampString;
  leadId: UUIDString;
  propertyId: UUIDString;
  membershipId: UUIDString;
  actorUid: string;
  status: ViewingRequestStatus;
  cancelViewing: boolean;
  viewingId: UUIDString;
  step: string;
  noticeLeadId?: UUIDString | null;
  title: string;
  body: string;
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

export interface ConfirmViewingRequestData {
  lead?: Lead_Key | null;
  firstResponse: number;
  viewing: LeadPropertyViewing_Key;
  moved?: LeadPropertyViewing_Key | null;
  request?: ViewingRequest_Key | null;
  bookedActivity: Activity_Key;
  bookedAudit: AuditLog_Key;
  movedActivity: Activity_Key;
  movedAudit: AuditLog_Key;
  viewingEvent: AutomationEvent_Key;
  notice: InAppNotification_Key;
}

export interface ConfirmViewingRequestVariables {
  organizationId: UUIDString;
  actorUid: string;
  id: UUIDString;
  leadId: UUIDString;
  propertyId: UUIDString;
  membershipId: UUIDString;
  expectedUpdatedAt: TimestampString;
  fromStatus: ViewingRequestStatus;
  startsAt: TimestampString;
  durationMinutes: number;
  viewingId: UUIDString;
  book: boolean;
  move: boolean;
  expiresAt: TimestampString;
  notes?: string | null;
  byClient: boolean;
  notify: boolean;
  noticeLeadId?: UUIDString | null;
  title: string;
  body: string;
  refuseClash?: boolean;
}

export interface Contact_Key {
  organizationId: UUIDString;
  id: UUIDString;
  __typename?: 'Contact_Key';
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

export interface DeclineViewingRequestData {
  request?: ViewingRequest_Key | null;
  activity_insert: Activity_Key;
  auditLog_insert: AuditLog_Key;
}

export interface DeclineViewingRequestVariables {
  organizationId: UUIDString;
  actorUid: string;
  id: UUIDString;
  leadId: UUIDString;
  expectedUpdatedAt: TimestampString;
  note?: string | null;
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

export interface LeadViewingRequestsData {
  requests: ({
    id: UUIDString;
    leadId: UUIDString;
    lead: {
      fullName: string;
    };
    propertyId: UUIDString;
    property: {
      propertyReference: string;
      propertyType: PropertyType;
      bedrooms?: number | null;
      community?: string | null;
      area?: string | null;
      emirate?: Emirate | null;
      project?: {
        projectName: string;
      };
    };
    membershipId: UUIDString;
    membership: {
      email: string;
      userProfile?: {
        displayName: string;
      };
    };
    durationMinutes: number;
    version: number;
    expiresAt: TimestampString;
    status: ViewingRequestStatus;
    startsAt?: TimestampString | null;
    clientNote?: string | null;
    agentNote?: string | null;
    updatedAt: TimestampString;
    viewing?: {
      id: UUIDString;
      scheduledAt: TimestampString;
      durationMinutes?: number | null;
      status: LeadPropertyViewingStatus;
    };
  })[];
}

export interface LeadViewingRequestsVariables {
  organizationId: UUIDString;
  actorUid: string;
  leadId: UUIDString;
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

export interface MailchimpConnection_Key {
  organizationId: UUIDString;
  __typename?: 'MailchimpConnection_Key';
}

export interface MailchimpMember_Key {
  organizationId: UUIDString;
  contactId: UUIDString;
  __typename?: 'MailchimpMember_Key';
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

export interface MoveLeadPropertyViewingData {
  lead?: Lead_Key | null;
  viewing?: LeadPropertyViewing_Key | null;
  activity_insert: Activity_Key;
  auditLog_insert: AuditLog_Key;
}

export interface MoveLeadPropertyViewingVariables {
  organizationId: UUIDString;
  actorUid: string;
  leadId: UUIDString;
  viewingId: UUIDString;
  expectedUpdatedAt: TimestampString;
  scheduledAt: TimestampString;
  durationMinutes: number;
  refuseClash?: boolean;
}

export interface OfferViewingTimeData {
  request?: ViewingRequest_Key | null;
  activity_insert: Activity_Key;
  auditLog_insert: AuditLog_Key;
}

export interface OfferViewingTimeVariables {
  organizationId: UUIDString;
  actorUid: string;
  id: UUIDString;
  leadId: UUIDString;
  expectedUpdatedAt: TimestampString;
  startsAt: TimestampString;
  heldUntil: TimestampString;
  note?: string | null;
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

export interface RateLimitCounter_Key {
  bucketKey: string;
  __typename?: 'RateLimitCounter_Key';
}

export interface RemindViewingAgentData {
  claimed?: LeadPropertyViewing_Key | null;
  notice: InAppNotification_Key;
}

export interface RemindViewingAgentVariables {
  organizationId: UUIDString;
  viewingId: UUIDString;
  scheduledAt: TimestampString;
  membershipId: UUIDString;
  actorUid: string;
  leadId?: UUIDString | null;
  title: string;
  body: string;
}

export interface RemindViewingRequestData {
  claimed?: ViewingRequest_Key | null;
  notice: InAppNotification_Key;
  admins: InAppNotification_Key;
}

export interface RemindViewingRequestVariables {
  organizationId: UUIDString;
  id: UUIDString;
  expectedUpdatedAt: TimestampString;
  membershipId: UUIDString;
  actorUid: string;
  leadId: UUIDString;
  noticeLeadId?: UUIDString | null;
  title: string;
  body: string;
}

export interface RemoveCalendarBlockData {
  removed: number;
}

export interface RemoveCalendarBlockVariables {
  organizationId: UUIDString;
  actorUid: string;
  id: UUIDString;
}

export interface RequestViewingTimeData {
  request?: ViewingRequest_Key | null;
  agreement: ViewingReminderAgreement_Key;
  notice: InAppNotification_Key;
  activity_insert: Activity_Key;
  auditLog_insert: AuditLog_Key;
}

export interface RequestViewingTimeVariables {
  organizationId: UUIDString;
  id: UUIDString;
  version: number;
  expectedUpdatedAt: TimestampString;
  leadId: UUIDString;
  propertyId: UUIDString;
  membershipId: UUIDString;
  actorUid: string;
  startsAt: TimestampString;
  durationMinutes: number;
  heldUntil: TimestampString;
  remindAt: TimestampString;
  note?: string | null;
  agreed: boolean;
  contactId: UUIDString;
  phone: string;
  wording: string;
  noticeLeadId?: UUIDString | null;
  title: string;
  body: string;
}

export interface SaveViewingLinkData {
  link: ViewingRequest_Key;
  restarted?: ViewingRequest_Key | null;
  activity_insert: Activity_Key;
  auditLog_insert: AuditLog_Key;
}

export interface SaveViewingLinkVariables {
  organizationId: UUIDString;
  actorUid: string;
  id: UUIDString;
  version: number;
  leadId: UUIDString;
  propertyId: UUIDString;
  membershipId: UUIDString;
  durationMinutes: number;
  expiresAt: TimestampString;
  restart: boolean;
}

export interface SaveWorkingHoursData {
  workingHours_upsert: WorkingHours_Key;
}

export interface SaveWorkingHoursVariables {
  organizationId: UUIDString;
  actorUid: string;
  week: unknown;
}

export interface ScheduledAutomationJob_Key {
  organizationId: UUIDString;
  id: UUIDString;
  __typename?: 'ScheduledAutomationJob_Key';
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

export interface ViewingLinkForData {
  requests: ({
    id: UUIDString;
    version: number;
    status: ViewingRequestStatus;
    startsAt?: TimestampString | null;
    viewing?: {
      scheduledAt: TimestampString;
      durationMinutes?: number | null;
      status: LeadPropertyViewingStatus;
    };
  })[];
}

export interface ViewingLinkForVariables {
  organizationId: UUIDString;
  leadId: UUIDString;
  propertyId: UUIDString;
}

export interface ViewingReminderAgreementForData {
  agreement?: {
    normalizedPhone: string;
    withdrawnAt?: TimestampString | null;
  };
}

export interface ViewingReminderAgreementForVariables {
  organizationId: UUIDString;
  contactId: UUIDString;
}

export interface ViewingReminderAgreement_Key {
  organizationId: UUIDString;
  contactId: UUIDString;
  __typename?: 'ViewingReminderAgreement_Key';
}

export interface ViewingRequestForServerData {
  requests: ({
    organizationId: UUIDString;
    organization: {
      name: string;
    };
    id: UUIDString;
    leadId: UUIDString;
    lead: {
      fullName: string;
      assignedMembershipId?: UUIDString | null;
      contactId?: UUIDString | null;
      contact?: {
        normalizedPhone?: string | null;
      };
    };
    propertyId: UUIDString;
    property: {
      propertyReference: string;
      propertyType: PropertyType;
      bedrooms?: number | null;
      community?: string | null;
      area?: string | null;
      emirate?: Emirate | null;
      inventoryStatus: InventoryStatus;
      assignedMembershipId?: UUIDString | null;
      project?: {
        projectName: string;
      };
    };
    membershipId: UUIDString;
    membership: {
      status: MembershipStatus;
      role: MembershipRole;
      email: string;
      userProfileUid?: string | null;
      userProfile?: {
        displayName: string;
      };
    };
    durationMinutes: number;
    version: number;
    expiresAt: TimestampString;
    status: ViewingRequestStatus;
    startsAt?: TimestampString | null;
    agentNote?: string | null;
    updatedAt: TimestampString;
    viewingId?: UUIDString | null;
    viewing?: {
      scheduledAt: TimestampString;
      durationMinutes?: number | null;
      status: LeadPropertyViewingStatus;
      updatedAt: TimestampString;
    };
  } & ViewingRequest_Key)[];
}

export interface ViewingRequestForServerVariables {
  id: UUIDString;
}

export interface ViewingRequest_Key {
  organizationId: UUIDString;
  id: UUIDString;
  __typename?: 'ViewingRequest_Key';
}

export interface ViewingRequestsToRemindData {
  requests: ({
    organizationId: UUIDString;
    id: UUIDString;
    leadId: UUIDString;
    startsAt?: TimestampString | null;
    updatedAt: TimestampString;
    membershipId: UUIDString;
    membership: {
      userProfileUid?: string | null;
      role: MembershipRole;
    };
    lead: {
      fullName: string;
      assignedMembershipId?: UUIDString | null;
    };
    property: {
      propertyReference: string;
      community?: string | null;
      project?: {
        projectName: string;
      };
    };
  } & ViewingRequest_Key)[];
}

export interface ViewingRequestsToRemindVariables {
  limit: number;
}

export interface ViewingTimeAccessData {
  lead?: {
    id: UUIDString;
  };
  property?: {
    id: UUIDString;
  };
  viewing?: {
    propertyId: UUIDString;
    assignedMembershipId?: UUIDString | null;
  };
}

export interface ViewingTimeAccessVariables {
  organizationId: UUIDString;
  actorUid: string;
  leadId: UUIDString;
  propertyId: UUIDString;
  viewingId: UUIDString;
}

export interface ViewingsToRemindData {
  viewings: ({
    organizationId: UUIDString;
    id: UUIDString;
    scheduledAt: TimestampString;
    leadId: UUIDString;
    assignedMembershipId?: UUIDString | null;
    assignedMembership?: {
      userProfileUid?: string | null;
      role: MembershipRole;
    };
    lead: {
      fullName: string;
      assignedMembershipId?: UUIDString | null;
    };
    property: {
      propertyReference: string;
      community?: string | null;
      project?: {
        projectName: string;
      };
    };
  } & LeadPropertyViewing_Key)[];
}

export interface ViewingsToRemindVariables {
  from: TimestampString;
  to: TimestampString;
  limit: number;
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

export interface WaitingViewingRequestsData {
  requests: ({
    id: UUIDString;
    leadId: UUIDString;
    lead: {
      fullName: string;
    };
    propertyId: UUIDString;
    property: {
      propertyReference: string;
      propertyType: PropertyType;
      bedrooms?: number | null;
      community?: string | null;
      area?: string | null;
      emirate?: Emirate | null;
      project?: {
        projectName: string;
      };
    };
    membershipId: UUIDString;
    membership: {
      email: string;
      userProfile?: {
        displayName: string;
      };
    };
    durationMinutes: number;
    version: number;
    expiresAt: TimestampString;
    status: ViewingRequestStatus;
    startsAt?: TimestampString | null;
    clientNote?: string | null;
    agentNote?: string | null;
    updatedAt: TimestampString;
    viewing?: {
      id: UUIDString;
      scheduledAt: TimestampString;
      durationMinutes?: number | null;
      status: LeadPropertyViewingStatus;
    };
  })[];
}

export interface WaitingViewingRequestsVariables {
  organizationId: UUIDString;
  actorUid: string;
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

/** Generated Node Admin SDK operation action function for the 'LeadViewingRequests' Query. Allow users to execute without passing in DataConnect. */
export function leadViewingRequests(dc: DataConnect, vars: LeadViewingRequestsVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<LeadViewingRequestsData>>;
/** Generated Node Admin SDK operation action function for the 'LeadViewingRequests' Query. Allow users to pass in custom DataConnect instances. */
export function leadViewingRequests(vars: LeadViewingRequestsVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<LeadViewingRequestsData>>;

/** Generated Node Admin SDK operation action function for the 'WaitingViewingRequests' Query. Allow users to execute without passing in DataConnect. */
export function waitingViewingRequests(dc: DataConnect, vars: WaitingViewingRequestsVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<WaitingViewingRequestsData>>;
/** Generated Node Admin SDK operation action function for the 'WaitingViewingRequests' Query. Allow users to pass in custom DataConnect instances. */
export function waitingViewingRequests(vars: WaitingViewingRequestsVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<WaitingViewingRequestsData>>;

/** Generated Node Admin SDK operation action function for the 'ViewingLinkFor' Query. Allow users to execute without passing in DataConnect. */
export function viewingLinkFor(dc: DataConnect, vars: ViewingLinkForVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<ViewingLinkForData>>;
/** Generated Node Admin SDK operation action function for the 'ViewingLinkFor' Query. Allow users to pass in custom DataConnect instances. */
export function viewingLinkFor(vars: ViewingLinkForVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<ViewingLinkForData>>;

/** Generated Node Admin SDK operation action function for the 'SaveViewingLink' Mutation. Allow users to execute without passing in DataConnect. */
export function saveViewingLink(dc: DataConnect, vars: SaveViewingLinkVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<SaveViewingLinkData>>;
/** Generated Node Admin SDK operation action function for the 'SaveViewingLink' Mutation. Allow users to pass in custom DataConnect instances. */
export function saveViewingLink(vars: SaveViewingLinkVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<SaveViewingLinkData>>;

/** Generated Node Admin SDK operation action function for the 'ViewingRequestForServer' Query. Allow users to execute without passing in DataConnect. */
export function viewingRequestForServer(dc: DataConnect, vars: ViewingRequestForServerVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<ViewingRequestForServerData>>;
/** Generated Node Admin SDK operation action function for the 'ViewingRequestForServer' Query. Allow users to pass in custom DataConnect instances. */
export function viewingRequestForServer(vars: ViewingRequestForServerVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<ViewingRequestForServerData>>;

/** Generated Node Admin SDK operation action function for the 'ViewingReminderAgreementFor' Query. Allow users to execute without passing in DataConnect. */
export function viewingReminderAgreementFor(dc: DataConnect, vars: ViewingReminderAgreementForVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<ViewingReminderAgreementForData>>;
/** Generated Node Admin SDK operation action function for the 'ViewingReminderAgreementFor' Query. Allow users to pass in custom DataConnect instances. */
export function viewingReminderAgreementFor(vars: ViewingReminderAgreementForVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<ViewingReminderAgreementForData>>;

/** Generated Node Admin SDK operation action function for the 'BookingBusyTimes' Query. Allow users to execute without passing in DataConnect. */
export function bookingBusyTimes(dc: DataConnect, vars: BookingBusyTimesVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<BookingBusyTimesData>>;
/** Generated Node Admin SDK operation action function for the 'BookingBusyTimes' Query. Allow users to pass in custom DataConnect instances. */
export function bookingBusyTimes(vars: BookingBusyTimesVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<BookingBusyTimesData>>;

/** Generated Node Admin SDK operation action function for the 'RequestViewingTime' Mutation. Allow users to execute without passing in DataConnect. */
export function requestViewingTime(dc: DataConnect, vars: RequestViewingTimeVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<RequestViewingTimeData>>;
/** Generated Node Admin SDK operation action function for the 'RequestViewingTime' Mutation. Allow users to pass in custom DataConnect instances. */
export function requestViewingTime(vars: RequestViewingTimeVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<RequestViewingTimeData>>;

/** Generated Node Admin SDK operation action function for the 'CloseViewingRequestByClient' Mutation. Allow users to execute without passing in DataConnect. */
export function closeViewingRequestByClient(dc: DataConnect, vars: CloseViewingRequestByClientVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<CloseViewingRequestByClientData>>;
/** Generated Node Admin SDK operation action function for the 'CloseViewingRequestByClient' Mutation. Allow users to pass in custom DataConnect instances. */
export function closeViewingRequestByClient(vars: CloseViewingRequestByClientVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<CloseViewingRequestByClientData>>;

/** Generated Node Admin SDK operation action function for the 'OfferViewingTime' Mutation. Allow users to execute without passing in DataConnect. */
export function offerViewingTime(dc: DataConnect, vars: OfferViewingTimeVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<OfferViewingTimeData>>;
/** Generated Node Admin SDK operation action function for the 'OfferViewingTime' Mutation. Allow users to pass in custom DataConnect instances. */
export function offerViewingTime(vars: OfferViewingTimeVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<OfferViewingTimeData>>;

/** Generated Node Admin SDK operation action function for the 'DeclineViewingRequest' Mutation. Allow users to execute without passing in DataConnect. */
export function declineViewingRequest(dc: DataConnect, vars: DeclineViewingRequestVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<DeclineViewingRequestData>>;
/** Generated Node Admin SDK operation action function for the 'DeclineViewingRequest' Mutation. Allow users to pass in custom DataConnect instances. */
export function declineViewingRequest(vars: DeclineViewingRequestVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<DeclineViewingRequestData>>;

/** Generated Node Admin SDK operation action function for the 'ConfirmViewingRequest' Mutation. Allow users to execute without passing in DataConnect. */
export function confirmViewingRequest(dc: DataConnect, vars: ConfirmViewingRequestVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<ConfirmViewingRequestData>>;
/** Generated Node Admin SDK operation action function for the 'ConfirmViewingRequest' Mutation. Allow users to pass in custom DataConnect instances. */
export function confirmViewingRequest(vars: ConfirmViewingRequestVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<ConfirmViewingRequestData>>;

/** Generated Node Admin SDK operation action function for the 'ViewingRequestsToRemind' Query. Allow users to execute without passing in DataConnect. */
export function viewingRequestsToRemind(dc: DataConnect, vars: ViewingRequestsToRemindVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<ViewingRequestsToRemindData>>;
/** Generated Node Admin SDK operation action function for the 'ViewingRequestsToRemind' Query. Allow users to pass in custom DataConnect instances. */
export function viewingRequestsToRemind(vars: ViewingRequestsToRemindVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<ViewingRequestsToRemindData>>;

/** Generated Node Admin SDK operation action function for the 'RemindViewingRequest' Mutation. Allow users to execute without passing in DataConnect. */
export function remindViewingRequest(dc: DataConnect, vars: RemindViewingRequestVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<RemindViewingRequestData>>;
/** Generated Node Admin SDK operation action function for the 'RemindViewingRequest' Mutation. Allow users to pass in custom DataConnect instances. */
export function remindViewingRequest(vars: RemindViewingRequestVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<RemindViewingRequestData>>;

/** Generated Node Admin SDK operation action function for the 'CalendarPeriod' Query. Allow users to execute without passing in DataConnect. */
export function calendarPeriod(dc: DataConnect, vars: CalendarPeriodVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<CalendarPeriodData>>;
/** Generated Node Admin SDK operation action function for the 'CalendarPeriod' Query. Allow users to pass in custom DataConnect instances. */
export function calendarPeriod(vars: CalendarPeriodVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<CalendarPeriodData>>;

/** Generated Node Admin SDK operation action function for the 'SaveWorkingHours' Mutation. Allow users to execute without passing in DataConnect. */
export function saveWorkingHours(dc: DataConnect, vars: SaveWorkingHoursVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<SaveWorkingHoursData>>;
/** Generated Node Admin SDK operation action function for the 'SaveWorkingHours' Mutation. Allow users to pass in custom DataConnect instances. */
export function saveWorkingHours(vars: SaveWorkingHoursVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<SaveWorkingHoursData>>;

/** Generated Node Admin SDK operation action function for the 'AddCalendarBlock' Mutation. Allow users to execute without passing in DataConnect. */
export function addCalendarBlock(dc: DataConnect, vars: AddCalendarBlockVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<AddCalendarBlockData>>;
/** Generated Node Admin SDK operation action function for the 'AddCalendarBlock' Mutation. Allow users to pass in custom DataConnect instances. */
export function addCalendarBlock(vars: AddCalendarBlockVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<AddCalendarBlockData>>;

/** Generated Node Admin SDK operation action function for the 'RemoveCalendarBlock' Mutation. Allow users to execute without passing in DataConnect. */
export function removeCalendarBlock(dc: DataConnect, vars: RemoveCalendarBlockVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<RemoveCalendarBlockData>>;
/** Generated Node Admin SDK operation action function for the 'RemoveCalendarBlock' Mutation. Allow users to pass in custom DataConnect instances. */
export function removeCalendarBlock(vars: RemoveCalendarBlockVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<RemoveCalendarBlockData>>;

/** Generated Node Admin SDK operation action function for the 'ViewingTimeAccess' Query. Allow users to execute without passing in DataConnect. */
export function viewingTimeAccess(dc: DataConnect, vars: ViewingTimeAccessVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<ViewingTimeAccessData>>;
/** Generated Node Admin SDK operation action function for the 'ViewingTimeAccess' Query. Allow users to pass in custom DataConnect instances. */
export function viewingTimeAccess(vars: ViewingTimeAccessVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<ViewingTimeAccessData>>;

/** Generated Node Admin SDK operation action function for the 'MoveLeadPropertyViewing' Mutation. Allow users to execute without passing in DataConnect. */
export function moveLeadPropertyViewing(dc: DataConnect, vars: MoveLeadPropertyViewingVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<MoveLeadPropertyViewingData>>;
/** Generated Node Admin SDK operation action function for the 'MoveLeadPropertyViewing' Mutation. Allow users to pass in custom DataConnect instances. */
export function moveLeadPropertyViewing(vars: MoveLeadPropertyViewingVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<MoveLeadPropertyViewingData>>;

/** Generated Node Admin SDK operation action function for the 'ViewingsToRemind' Query. Allow users to execute without passing in DataConnect. */
export function viewingsToRemind(dc: DataConnect, vars: ViewingsToRemindVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<ViewingsToRemindData>>;
/** Generated Node Admin SDK operation action function for the 'ViewingsToRemind' Query. Allow users to pass in custom DataConnect instances. */
export function viewingsToRemind(vars: ViewingsToRemindVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<ViewingsToRemindData>>;

/** Generated Node Admin SDK operation action function for the 'RemindViewingAgent' Mutation. Allow users to execute without passing in DataConnect. */
export function remindViewingAgent(dc: DataConnect, vars: RemindViewingAgentVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<RemindViewingAgentData>>;
/** Generated Node Admin SDK operation action function for the 'RemindViewingAgent' Mutation. Allow users to pass in custom DataConnect instances. */
export function remindViewingAgent(vars: RemindViewingAgentVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<RemindViewingAgentData>>;

