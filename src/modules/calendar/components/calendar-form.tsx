import { LoaderCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { LeadField, LeadFormMessage, selectClassName } from "@/modules/leads/components/lead-ui";
import { DEFAULT_VIEWING_MINUTES, lengthLabel, VIEWING_LENGTHS } from "../model";

/** When a viewing starts and how long it lasts, in Dubai time. */
export function TimeFields({ id, start, minutes = DEFAULT_VIEWING_MINUTES }: { id: string; start?: string; minutes?: number }) {
  // A length from elsewhere keeps its own option.
  const lengths = [...new Set<number>([...VIEWING_LENGTHS, minutes])].sort((a, b) => a - b);
  return <div className="grid gap-4 sm:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
    <LeadField id={`${id}-date`} label="Date and time"><Input id={`${id}-date`} name="scheduledAt" type="datetime-local" required defaultValue={start} className="h-10" /></LeadField>
    <LeadField id={`${id}-length`} label="Length"><select id={`${id}-length`} name="durationMinutes" defaultValue={minutes} className={selectClassName}>{lengths.map(value => <option key={value} value={value}>{lengthLabel(value)}</option>)}</select></LeadField>
  </div>;
}

/** The end of a calendar form: a clash as a question, an error as an error, and the button that fits. */
export function FormEnd({ clash, error, pending, save, anyway, disabled = false, onCancel }: { clash: string; error: string; pending: boolean; save: string; anyway: string; disabled?: boolean; onCancel?: () => void }) {
  return <>
    {clash && <p role="alert" className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2.5 text-sm">{clash} Choose another time, or go on if that is fine.</p>}
    <LeadFormMessage message={error} />
    <div className="flex justify-end gap-2">
      {onCancel && <Button type="button" variant="outline" disabled={pending} onClick={onCancel}>Cancel</Button>}
      <Button type="submit" disabled={disabled || pending}>{pending && <LoaderCircle className="animate-spin" aria-hidden="true" />}{clash ? anyway : save}</Button>
    </div>
  </>;
}
