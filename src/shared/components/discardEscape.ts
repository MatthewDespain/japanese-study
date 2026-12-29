/** Prevent a rapid second Escape (or a held key) closing a discard warning. */
export const DISCARD_ESCAPE_DELAY_MS = 500

export function canDismissModalByEscape(elapsedMs: number, delayMs: number, repeat: boolean): boolean {
  return !repeat && elapsedMs >= delayMs
}
