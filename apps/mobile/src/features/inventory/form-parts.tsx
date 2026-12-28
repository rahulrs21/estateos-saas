import { formatMinorPrice, minorFromMajor, type InventoryOptions, type Picked } from "@estateos/shared/mobile";
import type { ComponentProps } from "react";
import { View } from "react-native";

import { ChipButton, ChoiceBox, FieldBox } from "@/components/ui/rich-form";
import { Text } from "@/components/ui/text";

/** An amount in dirhams, read back under the box with its thousands ("AED 2,810,000"). */
export function PriceField(props: ComponentProps<typeof FieldBox>) {
  const shown = props.error ? null : formatMinorPrice(minorFromMajor(props.value ?? "") ?? null);
  return (
    <View style={{ gap: 6 }}>
      <FieldBox keyboardType="decimal-pad" maxLength={24} {...props} />
      {shown ? <Text variant="footnote" color="secondaryLabel">{shown}</Text> : null}
    </View>
  );
}

interface OptionsQuery { data?: InventoryOptions; isError: boolean; refetch: () => unknown }

/** Who the record is given to: owners and administrators choose an active agent; an agent's own listings are theirs. */
export function AgentChoice({ label, role, value, options, disabled, show, onChange }: {
  label: string; role: string; value: Picked | null; options: OptionsQuery; disabled: boolean;
  show: (request: { title: string; actions: { label: string; selected?: boolean; onPress: () => void }[] }) => void;
  onChange: (agent: Picked | null) => void;
}) {
  if (role === "AGENT") return <Text variant="footnote" color="secondaryLabel">This listing is assigned to you. An owner or administrator approves it.</Text>;
  const agents = options.data?.agents;
  if (!agents && options.isError) {
    return (
      <View style={{ gap: 6, alignItems: "flex-start" }}>
        <Text variant="footnote" color="secondaryLabel">{`${label}: ${value?.name ?? "none"}. The agents did not load.`}</Text>
        <ChipButton label="Try Again" accessibilityLabel="Try loading the agents again" onPress={() => { void options.refetch(); }} />
      </View>
    );
  }
  return (
    <ChoiceBox
      label={label}
      value={agents ? value?.name ?? "Unassigned" : value?.name ?? "Loading"}
      onPress={() => {
        if (disabled || !agents) return;
        show({ title: label, actions: [
          { label: "Unassigned", selected: !value, onPress: () => onChange(null) },
          ...agents.map(agent => ({ label: agent.name, selected: agent.id === value?.id, onPress: () => onChange(agent) })),
        ] });
      }}
    />
  );
}
