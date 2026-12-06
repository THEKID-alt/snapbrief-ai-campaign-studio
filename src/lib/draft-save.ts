/** A completed save acknowledges only the submitted draft, not later edits. */
export function reconcileSavedDraft<T>(current: T | null, submitted: T, saved: T): T | null {
  return JSON.stringify(current) === JSON.stringify(submitted) ? saved : current;
}

/** Clear a keyed draft only if it still matches the completed submission. */
export function clearSubmittedDraft<T>(current: T | undefined, submitted: T): T | undefined {
  return JSON.stringify(current) === JSON.stringify(submitted) ? undefined : current;
}