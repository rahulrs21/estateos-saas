import { formatFileSize } from "@estateos/shared/deals";
import { PAPER_NAME_MAX, paperDetails } from "@estateos/shared/mobile";
import { router, Stack, useLocalSearchParams } from "expo-router";
import { useEffect, useRef, useState } from "react";

import { forgetPapers, useAddDealPapers, useDeal } from "@/api/deals";
import { useActionSheet } from "@/components/ui/action-sheet";
import { ChoiceBox, FieldBox, FormCard, SwitchRow } from "@/components/ui/rich-form";
import { RichSheet } from "@/components/ui/rich-sheet";
import { useActiveCompany } from "@/features/company/active-company";
import { DealSheetLoading } from "@/features/deals/deal-sheet-loading";
import { paperSources, usePickPapers, type PaperSource } from "@/features/deals/pick-papers";
import { useFinish } from "@/lib/action-done";
import type { Paper } from "@/lib/private-files";
import { useDiscardGuard } from "@/lib/use-discard-guard";

/** A paper that is not on the checklist, with a name typed in. */
export default function DealPaperOtherScreen() {
  const { dealId = "" } = useLocalSearchParams<{ dealId: string }>();
  const { company } = useActiveCompany();
  const query = useDeal(company.id, dealId);
  const [opened, setOpened] = useState(false);
  if (!opened && query.data?.documents.canOpen) setOpened(true);
  if (!opened) return <DealSheetLoading title="Add Document" query={query} refused={query.data ? "Only the responsible agent, owners and administrators can add documents." : null} />;
  return <Form companyId={company.id} dealId={dealId} />;
}

function Form({ companyId, dealId }: { companyId: string; dealId: string }) {
  const finish = useFinish();
  const { show, sheet } = useActionSheet();
  const pick = usePickPapers();
  const add = useAddDealPapers(companyId, dealId);
  const [label, setLabel] = useState("");
  const [identity, setIdentity] = useState(false);
  const [papers, setPapers] = useState<Paper[]>([]);
  const [error, setError] = useState<string | null>(null);
  const guard = useDiscardGuard(label.trim() !== "" || papers.length > 0, { title: "Discard this document?", message: "It will not be added to the deal." });
  const kept = useRef<Paper[]>([]);
  // Given up or sent: the copies the camera and the pickers made go either way.
  useEffect(() => () => forgetPapers(kept.current), []);

  async function choose(source: PaperSource) {
    const picked = await pick(source);
    if (!picked) return;
    forgetPapers(kept.current);
    kept.current = picked;
    setPapers(picked);
    setError(null);
  }
  async function save() {
    if (add.isPending) return;
    const details = paperDetails("OTHER", label, identity);
    if (!details.ok) { setError(details.message); return; }
    if (!papers.length) { setError("Choose a file."); return; }
    setError(null);
    const { added, failed, reason } = await add.mutateAsync({ papers, item: "OTHER", label, identity });
    if (!failed) { guard.leave(); finish(added === 1 ? "Document added" : `${added} files added`, () => router.back()); return; }
    // Those that arrived are not sent twice.
    setPapers(papers.slice(added));
    setError(added ? `${added} added, ${failed} not added. ${reason ?? "Try again."}` : reason ?? "The document was not added. Try again.");
  }

  const size = papers.reduce((total, paper) => total + paper.size, 0);
  return (
    <RichSheet
      title="Add Document"
      subtitle="A paper that is not on the checklist"
      onClose={() => router.back()}
      message={error}
      action={{ title: "Add Document", busyLabel: "Adding", busy: add.isPending, disabled: !label.trim() || !papers.length, onPress: () => { void save(); } }}
    >
      <Stack.Screen options={{ gestureEnabled: !guard.guarding }} />
      <FormCard symbol="doc" title="Document" footer="PDF or photo, up to 20 MB. Only the responsible agent, owners and administrators can open it.">
        <FieldBox label="What is it?" value={label} onChangeText={setLabel} placeholder="Power of attorney" maxLength={PAPER_NAME_MAX} editable={!add.isPending} />
        <ChoiceBox
          label="File"
          value={papers.length ? `${papers.length === 1 ? papers[0]!.name : `${papers.length} photos`} · ${formatFileSize(size)}` : "Choose a file"}
          onPress={() => { if (!add.isPending) show({ title: "Add a file", actions: paperSources().map(({ source, label: name }) => ({ label: name, onPress: () => { void choose(source); } })) }); }}
        />
      </FormCard>
      <FormCard symbol="shield" title="Privacy" footer="Turn this on for a passport or Emirates ID, so every opening is recorded.">
        <SwitchRow title="This is an identity document" value={identity} onValueChange={setIdentity} disabled={add.isPending} />
      </FormCard>
      {sheet}
    </RichSheet>
  );
}
