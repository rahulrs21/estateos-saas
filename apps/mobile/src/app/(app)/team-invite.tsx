import { companyRoleLabels, grantableRoles, inviteEmail, TEAM_ROLES_EXPLAINED, type GrantedRole } from "@estateos/shared/mobile";
import { router, Stack } from "expo-router";
import { useState } from "react";
import { View } from "react-native";

import { ApiError } from "@/api/client";
import { useInvite } from "@/api/team";
import { FieldBox, FormCard, SelectRow } from "@/components/ui/rich-form";
import { RichSheet } from "@/components/ui/rich-sheet";
import { Text } from "@/components/ui/text";
import { useToast } from "@/components/ui/toast";
import { useActiveCompany } from "@/features/company/active-company";
import { showInvitationSent } from "@/features/team/invitation-sent";
import { useFinish } from "@/lib/action-done";
import { useDiscardGuard } from "@/lib/use-discard-guard";

/** Invites one person by email with a role below the member's own. They join on the web, signed in with that address. */
export default function TeamInviteScreen() {
  const { company } = useActiveCompany();
  const toast = useToast();
  const finish = useFinish();
  const invite = useInvite(company.id);
  const roles = grantableRoles(company.role);
  const [address, setAddress] = useState("");
  const [role, setRole] = useState<GrantedRole>("AGENT");
  const [emailError, setEmailError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const guard = useDiscardGuard(address.trim() !== "", { title: "Discard this invitation?", message: "Nobody has been invited yet." });

  if (!roles.length) return <RichSheet title="Invite" subtitle={company.name} onClose={() => router.back()} message="Owners and administrators manage the team.">{null}</RichSheet>;

  function send() {
    if (invite.isPending) return;
    const email = inviteEmail(address);
    setMessage(null);
    if (!email) { setEmailError("Enter a full email address."); return; }
    invite.mutate({ email, role }, {
      onSuccess: sent => { guard.leave(); finish("Invitation saved", () => { router.back(); showInvitationSent(sent, email, toast); }, { quiet: true }); },
      onError: failure => setMessage(failure instanceof ApiError ? failure.message : "The invitation could not be created. Try again."),
    });
  }

  return (
    <RichSheet title="Invite" subtitle={`To ${company.name}`} onClose={() => router.back()} message={message} action={{ title: "Invite", busyLabel: "Inviting", busy: invite.isPending, onPress: send }}>
      <Stack.Screen options={{ gestureEnabled: !guard.guarding }} />
      <FormCard symbol="envelope" title="Who" footer="They sign in on the EstateOS website with this address to join.">
        <FieldBox
          label="Email" value={address} onChangeText={value => { setAddress(value); setEmailError(null); }} error={emailError} placeholder="name@company.com"
          keyboardType="email-address" autoCapitalize="none" autoCorrect={false} autoComplete="off" maxLength={254} editable={!invite.isPending}
        />
      </FormCard>
      <FormCard symbol="shield" title="Role" footer="You can change it later.">
        <View accessibilityRole="radiogroup" style={{ gap: 8 }}>
          {roles.map(value => <SelectRow key={value} title={companyRoleLabels[value]} selected={role === value} disabled={invite.isPending} onPress={() => setRole(value)} />)}
        </View>
        <Text variant="subhead" color="secondaryLabel">{TEAM_ROLES_EXPLAINED[role]}</Text>
      </FormCard>
    </RichSheet>
  );
}
