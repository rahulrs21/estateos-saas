const { validateAdminArgs } = require('firebase-admin/data-connect');

const LeadPropertyViewingConfirmation = {
  PENDING: "PENDING",
  CONFIRMED: "CONFIRMED",
  DECLINED: "DECLINED",
}
exports.LeadPropertyViewingConfirmation = LeadPropertyViewingConfirmation;

const LeadPropertyViewingStatus = {
  SCHEDULED: "SCHEDULED",
  COMPLETED: "COMPLETED",
  CANCELLED: "CANCELLED",
}
exports.LeadPropertyViewingStatus = LeadPropertyViewingStatus;

const MeetingStatus = {
  SCHEDULED: "SCHEDULED",
  COMPLETED: "COMPLETED",
  CANCELLED: "CANCELLED",
  NO_SHOW: "NO_SHOW",
}
exports.MeetingStatus = MeetingStatus;

const MembershipRole = {
  OWNER: "OWNER",
  ADMIN: "ADMIN",
  MANAGER: "MANAGER",
  AGENT: "AGENT",
}
exports.MembershipRole = MembershipRole;

const VideoCallKind = {
  TEAM: "TEAM",
  CLIENT: "CLIENT",
}
exports.VideoCallKind = VideoCallKind;

const VideoCallStatus = {
  SCHEDULED: "SCHEDULED",
  LIVE: "LIVE",
  ENDED: "ENDED",
  CANCELLED: "CANCELLED",
}
exports.VideoCallStatus = VideoCallStatus;

const ViewingRequestStatus = {
  OPEN: "OPEN",
  REQUESTED: "REQUESTED",
  OFFERED: "OFFERED",
  DECLINED: "DECLINED",
  CONFIRMED: "CONFIRMED",
  CANCELLED: "CANCELLED",
}
exports.ViewingRequestStatus = ViewingRequestStatus;

const connectorConfig = {
  connector: 'calendar',
  serviceId: 'estateos',
  location: 'us-east4'
};
exports.connectorConfig = connectorConfig;

function leadViewingRequests(dcOrVarsOrOptions, varsOrOptions, options) {
  const { dc: dcInstance, vars: inputVars, options: inputOpts} = validateAdminArgs(connectorConfig, dcOrVarsOrOptions, varsOrOptions, options, true, true);
  dcInstance.useGen(true);
  return dcInstance.executeQuery('LeadViewingRequests', inputVars, inputOpts);
}
exports.leadViewingRequests = leadViewingRequests;

function waitingViewingRequests(dcOrVarsOrOptions, varsOrOptions, options) {
  const { dc: dcInstance, vars: inputVars, options: inputOpts} = validateAdminArgs(connectorConfig, dcOrVarsOrOptions, varsOrOptions, options, true, true);
  dcInstance.useGen(true);
  return dcInstance.executeQuery('WaitingViewingRequests', inputVars, inputOpts);
}
exports.waitingViewingRequests = waitingViewingRequests;

function viewingLinkFor(dcOrVarsOrOptions, varsOrOptions, options) {
  const { dc: dcInstance, vars: inputVars, options: inputOpts} = validateAdminArgs(connectorConfig, dcOrVarsOrOptions, varsOrOptions, options, true, true);
  dcInstance.useGen(true);
  return dcInstance.executeQuery('ViewingLinkFor', inputVars, inputOpts);
}
exports.viewingLinkFor = viewingLinkFor;

function saveViewingLink(dcOrVarsOrOptions, varsOrOptions, options) {
  const { dc: dcInstance, vars: inputVars, options: inputOpts} = validateAdminArgs(connectorConfig, dcOrVarsOrOptions, varsOrOptions, options, true, true);
  dcInstance.useGen(true);
  return dcInstance.executeMutation('SaveViewingLink', inputVars, inputOpts);
}
exports.saveViewingLink = saveViewingLink;

function viewingRequestForServer(dcOrVarsOrOptions, varsOrOptions, options) {
  const { dc: dcInstance, vars: inputVars, options: inputOpts} = validateAdminArgs(connectorConfig, dcOrVarsOrOptions, varsOrOptions, options, true, true);
  dcInstance.useGen(true);
  return dcInstance.executeQuery('ViewingRequestForServer', inputVars, inputOpts);
}
exports.viewingRequestForServer = viewingRequestForServer;

function viewingReminderAgreementFor(dcOrVarsOrOptions, varsOrOptions, options) {
  const { dc: dcInstance, vars: inputVars, options: inputOpts} = validateAdminArgs(connectorConfig, dcOrVarsOrOptions, varsOrOptions, options, true, true);
  dcInstance.useGen(true);
  return dcInstance.executeQuery('ViewingReminderAgreementFor', inputVars, inputOpts);
}
exports.viewingReminderAgreementFor = viewingReminderAgreementFor;

function bookingBusyTimes(dcOrVarsOrOptions, varsOrOptions, options) {
  const { dc: dcInstance, vars: inputVars, options: inputOpts} = validateAdminArgs(connectorConfig, dcOrVarsOrOptions, varsOrOptions, options, true, true);
  dcInstance.useGen(true);
  return dcInstance.executeQuery('BookingBusyTimes', inputVars, inputOpts);
}
exports.bookingBusyTimes = bookingBusyTimes;

function requestViewingTime(dcOrVarsOrOptions, varsOrOptions, options) {
  const { dc: dcInstance, vars: inputVars, options: inputOpts} = validateAdminArgs(connectorConfig, dcOrVarsOrOptions, varsOrOptions, options, true, true);
  dcInstance.useGen(true);
  return dcInstance.executeMutation('RequestViewingTime', inputVars, inputOpts);
}
exports.requestViewingTime = requestViewingTime;

function closeViewingRequestByClient(dcOrVarsOrOptions, varsOrOptions, options) {
  const { dc: dcInstance, vars: inputVars, options: inputOpts} = validateAdminArgs(connectorConfig, dcOrVarsOrOptions, varsOrOptions, options, true, true);
  dcInstance.useGen(true);
  return dcInstance.executeMutation('CloseViewingRequestByClient', inputVars, inputOpts);
}
exports.closeViewingRequestByClient = closeViewingRequestByClient;

function offerViewingTime(dcOrVarsOrOptions, varsOrOptions, options) {
  const { dc: dcInstance, vars: inputVars, options: inputOpts} = validateAdminArgs(connectorConfig, dcOrVarsOrOptions, varsOrOptions, options, true, true);
  dcInstance.useGen(true);
  return dcInstance.executeMutation('OfferViewingTime', inputVars, inputOpts);
}
exports.offerViewingTime = offerViewingTime;

function declineViewingRequest(dcOrVarsOrOptions, varsOrOptions, options) {
  const { dc: dcInstance, vars: inputVars, options: inputOpts} = validateAdminArgs(connectorConfig, dcOrVarsOrOptions, varsOrOptions, options, true, true);
  dcInstance.useGen(true);
  return dcInstance.executeMutation('DeclineViewingRequest', inputVars, inputOpts);
}
exports.declineViewingRequest = declineViewingRequest;

function confirmViewingRequest(dcOrVarsOrOptions, varsOrOptions, options) {
  const { dc: dcInstance, vars: inputVars, options: inputOpts} = validateAdminArgs(connectorConfig, dcOrVarsOrOptions, varsOrOptions, options, true, true);
  dcInstance.useGen(true);
  return dcInstance.executeMutation('ConfirmViewingRequest', inputVars, inputOpts);
}
exports.confirmViewingRequest = confirmViewingRequest;

function viewingRequestsToRemind(dcOrVarsOrOptions, varsOrOptions, options) {
  const { dc: dcInstance, vars: inputVars, options: inputOpts} = validateAdminArgs(connectorConfig, dcOrVarsOrOptions, varsOrOptions, options, true, true);
  dcInstance.useGen(true);
  return dcInstance.executeQuery('ViewingRequestsToRemind', inputVars, inputOpts);
}
exports.viewingRequestsToRemind = viewingRequestsToRemind;

function remindViewingRequest(dcOrVarsOrOptions, varsOrOptions, options) {
  const { dc: dcInstance, vars: inputVars, options: inputOpts} = validateAdminArgs(connectorConfig, dcOrVarsOrOptions, varsOrOptions, options, true, true);
  dcInstance.useGen(true);
  return dcInstance.executeMutation('RemindViewingRequest', inputVars, inputOpts);
}
exports.remindViewingRequest = remindViewingRequest;

function calendarPeriod(dcOrVarsOrOptions, varsOrOptions, options) {
  const { dc: dcInstance, vars: inputVars, options: inputOpts} = validateAdminArgs(connectorConfig, dcOrVarsOrOptions, varsOrOptions, options, true, true);
  dcInstance.useGen(true);
  return dcInstance.executeQuery('CalendarPeriod', inputVars, inputOpts);
}
exports.calendarPeriod = calendarPeriod;

function saveWorkingHours(dcOrVarsOrOptions, varsOrOptions, options) {
  const { dc: dcInstance, vars: inputVars, options: inputOpts} = validateAdminArgs(connectorConfig, dcOrVarsOrOptions, varsOrOptions, options, true, true);
  dcInstance.useGen(true);
  return dcInstance.executeMutation('SaveWorkingHours', inputVars, inputOpts);
}
exports.saveWorkingHours = saveWorkingHours;

function addCalendarBlock(dcOrVarsOrOptions, varsOrOptions, options) {
  const { dc: dcInstance, vars: inputVars, options: inputOpts} = validateAdminArgs(connectorConfig, dcOrVarsOrOptions, varsOrOptions, options, true, true);
  dcInstance.useGen(true);
  return dcInstance.executeMutation('AddCalendarBlock', inputVars, inputOpts);
}
exports.addCalendarBlock = addCalendarBlock;

function removeCalendarBlock(dcOrVarsOrOptions, varsOrOptions, options) {
  const { dc: dcInstance, vars: inputVars, options: inputOpts} = validateAdminArgs(connectorConfig, dcOrVarsOrOptions, varsOrOptions, options, true, true);
  dcInstance.useGen(true);
  return dcInstance.executeMutation('RemoveCalendarBlock', inputVars, inputOpts);
}
exports.removeCalendarBlock = removeCalendarBlock;

function viewingTimeAccess(dcOrVarsOrOptions, varsOrOptions, options) {
  const { dc: dcInstance, vars: inputVars, options: inputOpts} = validateAdminArgs(connectorConfig, dcOrVarsOrOptions, varsOrOptions, options, true, true);
  dcInstance.useGen(true);
  return dcInstance.executeQuery('ViewingTimeAccess', inputVars, inputOpts);
}
exports.viewingTimeAccess = viewingTimeAccess;

function moveLeadPropertyViewing(dcOrVarsOrOptions, varsOrOptions, options) {
  const { dc: dcInstance, vars: inputVars, options: inputOpts} = validateAdminArgs(connectorConfig, dcOrVarsOrOptions, varsOrOptions, options, true, true);
  dcInstance.useGen(true);
  return dcInstance.executeMutation('MoveLeadPropertyViewing', inputVars, inputOpts);
}
exports.moveLeadPropertyViewing = moveLeadPropertyViewing;

function viewingsToRemind(dcOrVarsOrOptions, varsOrOptions, options) {
  const { dc: dcInstance, vars: inputVars, options: inputOpts} = validateAdminArgs(connectorConfig, dcOrVarsOrOptions, varsOrOptions, options, true, true);
  dcInstance.useGen(true);
  return dcInstance.executeQuery('ViewingsToRemind', inputVars, inputOpts);
}
exports.viewingsToRemind = viewingsToRemind;

function remindViewingAgent(dcOrVarsOrOptions, varsOrOptions, options) {
  const { dc: dcInstance, vars: inputVars, options: inputOpts} = validateAdminArgs(connectorConfig, dcOrVarsOrOptions, varsOrOptions, options, true, true);
  dcInstance.useGen(true);
  return dcInstance.executeMutation('RemindViewingAgent', inputVars, inputOpts);
}
exports.remindViewingAgent = remindViewingAgent;

