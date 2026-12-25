import {
  companyRoleLabels, grantableRoles, managesTeam, TEAM_ROLES_EXPLAINED, TEAM_STATUS_CHOICES, TEAM_VIEWS,
  type GrantedRole, type MobileInvitation, type MobileTeamMember, type TeamView,
} from "@estateos/shared/mobile";
import { FlashList } from "@shopify/flash-list";
import { router } from "expo-router";
import { useMemo, useState } from "react";
import { ActivityIndicator, RefreshControl, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { ApiError } from "@/api/client";
import { useInvite, useTeam, useTeamChange, type TeamChange } from "@/api/team";
import { useActionSheet } from "@/components/ui/action-sheet";
import { GroupedSection } from "@/components/ui/grouped-section";
import { HeroButton, HeroHeader, HeroSearch } from "@/components/ui/hero-header";
import { ListRow } from "@/components/ui/list-row";
import { NoInternet, OfflineNote, waitsForInternet } from "@/components/ui/offline";
import { FilterPill } from "@/components/ui/pill";
import { ListSkeleton } from "@/components/ui/skeleton";
import { Text } from "@/components/ui/text";
import { useToast } from "@/components/ui/toast";
import { useActiveCompany } from "@/features/company/active-company";
import { FilterMenu } from "@/features/reports/report-parts";
import { showInvitationSent } from "@/features/team/invitation-sent";
import { InvitationRow, MemberRow } from "@/features/team/team-row";
import { ask } from "@/lib/ask";
import { useDebounced } from "@/lib/use-debounced";
import { groundStyle, useColors } from "@/theme";
import { radius, space } from "@/theme/tokens";

const VIEW_LABELS: Record<TeamView, string> = { members: "Members", invitations: "Invitations" };
const article = (role: GrantedRole) => (role === "MANAGER" ? "a" : "an");
type Row = { kind: "member"; id: string; member: MobileTeamMember } | { kind: "invitation"; id: string; invitation: MobileInvitation };

/**
 * The company's members and invitations, for owners and administrators. The server decides what this
 * member may change (canManage, canRenew, canReinvite) and checks it again with every change.
 */
export default function TeamScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const { show, sheet } = useActionSheet();
  const { company } = useActiveCompany();
  const allowed = managesTeam(company.role);
  const [view, setView] = useState<TeamView>("members");
  const [status, setStatus] = useState<string | null>(null);
  const [searchText, setSearchText] = useState("");
  const search = useDebounced(searchText.trim());
  const list = useTeam(company.id, { view, search, status }, allowed);
  const change = useTeamChange(company.id);
  const invite = useInvite(company.id);
  const [refreshing, setRefreshing] = useState(false);
  const saving = change.isPending ? change.variables.membershipId : invite.isPending && "renew" in invite.variables ? invite.variables.membershipId : null;

  const rows = useMemo(() => {
    const seen = new Set<string>();
    const all = (list.data?.pages ?? []).flatMap((page): Row[] => [
      ...page.members.map(member => ({ kind: "member" as const, id: member.id, member })),
      ...page.invitations.map(invitation => ({ kind: "invitation" as const, id: invitation.id, invitation })),
    ]);
    return all.filter(row => !seen.has(row.id) && Boolean(seen.add(row.id)));
  }, [list.data]);
  const refresh = async () => {
    setRefreshing(true);
    try { await list.refetch(); } finally { setRefreshing(false); }
  };
  const failed = (error: unknown) => ask("The change was not saved", error instanceof ApiError ? error.message : "Try again in a moment.");
  const save = (next: TeamChange, done: string) => change.mutate(next, { onSuccess: () => toast(done), onError: failed });

  function manageMember(member: MobileTeamMember) {
    if (saving) return;
    const name = member.name ?? member.email;
    show({
      title: name,
      actions: [
        ...grantableRoles(company.role).filter(role => role !== member.role).map(role => ({
          label: `Make ${companyRoleLabels[role]}`,
          onPress: () => ask(`Make ${name} ${article(role)} ${companyRoleLabels[role].toLowerCase()}?`, TEAM_ROLES_EXPLAINED[role], [
            { text: "Cancel", style: "cancel" },
            { text: "Change Role", onPress: () => save({ kind: "role", membershipId: member.id, role }, "Role changed") },
          ]),
        })),
        {
          label: "Suspend", destructive: true,
          onPress: () => ask(`Suspend ${name}?`, `They lose access to ${company.name}. EstateOS cannot bring a suspended member back yet.`, [
            { text: "Cancel", style: "cancel" },
            { text: "Suspend", style: "destructive", onPress: () => save({ kind: "suspend", membershipId: member.id }, "Member suspended") },
          ]),
        },
      ],
    });
  }

  function manageInvitation({ id: membershipId, email, canReinvite }: MobileInvitation) {
    if (saving) return;
    const renew = (kind: "reissue" | "reinvite") => invite.mutate({ renew: kind, membershipId }, { onSuccess: sent => showInvitationSent(sent, email, toast), onError: failed });
    show({
      title: email,
      actions: canReinvite ? [{ label: "Invite Again", onPress: () => renew("reinvite") }] : [
        { label: "New Link", onPress: () => ask("Make a new link?", `The current link for ${email} stops working.`, [{ text: "Cancel", style: "cancel" }, { text: "New Link", onPress: () => renew("reissue") }]) },
        {
          label: "Revoke Invitation", destructive: true,
          onPress: () => ask("Revoke this invitation?", `The link for ${email} stops working. You can invite them again later.`, [
            { text: "Cancel", style: "cancel" },
            { text: "Revoke", style: "destructive", onPress: () => save({ kind: "revoke", membershipId }, "Invitation revoked") },
          ]),
        },
      ],
    });
  }

  const filtered = Boolean(search || status);
  return (
    <View style={[styles.screen, { backgroundColor: colors.groupedBackground }]}>
      <HeroHeader
        title="Team"
        subtitle={company.name}
        onBack={() => router.back()}
        actions={allowed ? <HeroButton symbol="personAdd" label="Invite" onPress={() => router.push("/team-invite")} /> : undefined}
      >
        {allowed ? <HeroSearch value={searchText} onChangeText={setSearchText} placeholder={view === "members" ? "Search name or email" : "Search email"} accessibilityLabel="Search the team" /> : null}
      </HeroHeader>
      <View style={[styles.sheet, groundStyle(colors)]}>
        {!allowed ? (
          <View style={styles.state}>
            <Text variant="title3" color="secondaryLabel">Not Available</Text>
            <Text variant="subhead" color="secondaryLabel" style={styles.center}>Owners and administrators manage the team.</Text>
          </View>
        ) : (
          <>
            <View style={styles.views}>
              {TEAM_VIEWS.map(value => <FilterPill key={value} label={VIEW_LABELS[value]} selected={view === value} onPress={() => { setView(value); setStatus(null); }} />)}
              <FilterMenu name="Status" any="Any Status" options={TEAM_STATUS_CHOICES[view]} value={status} onChange={setStatus} show={show} />
            </View>
            <FlashList
              data={rows}
              keyExtractor={item => item.id}
              extraData={saving}
              renderItem={({ item }) => (
                <View style={styles.cardGap}>
                  {item.kind === "member"
                    ? <MemberRow member={item.member} saving={saving === item.id} onPress={manageMember} />
                    : <InvitationRow invitation={item.invitation} saving={saving === item.id} onPress={manageInvitation} />}
                </View>
              )}
              keyboardDismissMode="on-drag"
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={{ ...styles.content, paddingBottom: 32 + insets.bottom }}
              onEndReachedThreshold={0.6}
              onEndReached={() => {
                if (list.hasNextPage && !list.isFetchingNextPage && !list.isError) void list.fetchNextPage();
              }}
              refreshControl={<RefreshControl refreshing={refreshing && list.fetchStatus !== "paused"} onRefresh={refresh} tintColor={colors.secondaryLabel} />}
              ListHeaderComponent={<OfflineNote query={list} />}
              ListEmptyComponent={waitsForInternet(list) ? (
                <NoInternet onRetry={() => { void list.refetch(); }} />
              ) : list.isPending ? (
                <ListSkeleton label="Loading the team" />
              ) : list.isError ? (
                <GroupedSection footer={list.error instanceof ApiError ? list.error.message : "The team did not load."}>
                  <ListRow title="Try Again" titleColor="tint" accessory="none" onPress={() => { void list.refetch(); }} />
                </GroupedSection>
              ) : (
                <View style={styles.state}>
                  <Text variant="title3" color="secondaryLabel">{filtered ? "No Results" : "No Invitations"}</Text>
                  <Text variant="subhead" color="secondaryLabel" style={styles.center}>{filtered ? "Try another search or status." : "Tap Invite to add someone to the company."}</Text>
                </View>
              )}
              ListFooterComponent={list.isFetchingNextPage ? (
                <View style={styles.footer}><ActivityIndicator color={colors.secondaryLabel} /></View>
              ) : list.isError && rows.length ? (
                <GroupedSection footer="The list could not be updated.">
                  <ListRow title="Try Again" titleColor="tint" accessory="none" onPress={() => { void (list.isFetchNextPageError ? list.fetchNextPage() : list.refetch()); }} />
                </GroupedSection>
              ) : null}
            />
          </>
        )}
      </View>
      {sheet}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  sheet: { flex: 1, marginTop: -24, borderTopLeftRadius: radius.sheet, borderTopRightRadius: radius.sheet, overflow: "hidden" },
  views: { flexDirection: "row", flexWrap: "wrap", gap: 8, paddingHorizontal: space.screen, paddingTop: 16, paddingBottom: 10 },
  content: { paddingHorizontal: space.screen, paddingTop: 4 },
  cardGap: { marginBottom: 10 },
  state: { alignItems: "center", gap: 6, paddingVertical: 48, paddingHorizontal: 24 },
  center: { textAlign: "center" },
  footer: { paddingVertical: 20 },
});
