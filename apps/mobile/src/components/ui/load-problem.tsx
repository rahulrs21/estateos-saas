import { ApiError } from "@/api/client";

import { GroupedSection } from "./grouped-section";
import { ListRow } from "./list-row";

/** The server's final word on a record: removed, or not for this member. Asking again changes nothing. */
export const isUnavailable = (error: unknown) => error instanceof ApiError && (error.status === 400 || error.status === 403 || error.status === 404);

/**
 * In place of a record that did not open. One that was removed or given to someone else says so;
 * anything else says what went wrong and can be tried again.
 */
export function LoadProblem({ record, error, missing = false, onRetry }: {
  /** "lead", "conversation": used in the sentences. */
  record: string;
  error: unknown;
  /** The link itself is not a valid one. */
  missing?: boolean;
  onRetry: () => void;
}) {
  if (missing || isUnavailable(error)) {
    return (
      <GroupedSection footer="It may have been removed, or it is not available to you.">
        <ListRow title={`This ${record} is unavailable`} titleColor="secondaryLabel" />
      </GroupedSection>
    );
  }
  return (
    <GroupedSection footer={error instanceof ApiError ? error.message : `This ${record} did not load.`}>
      <ListRow title="Try Again" titleColor="tint" accessory="none" onPress={onRetry} />
    </GroupedSection>
  );
}
