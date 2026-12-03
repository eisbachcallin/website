/** An event counts as upcoming until two days after its date. */
export const UPCOMING_GRACE_DAYS = 2

/** Pure date logic (no file system), so it can also run in the browser. */
export function isUpcoming(event: { date: string }, now: Date): boolean {
  const cutOff = new Date(now)
  cutOff.setUTCDate(cutOff.getUTCDate() - UPCOMING_GRACE_DAYS)
  return new Date(event.date) >= cutOff
}
