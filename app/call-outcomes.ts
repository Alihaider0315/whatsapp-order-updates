/**
 * Call outcomes for the COD call fallback. Kept in a shared (non-server)
 * module because both the route UI and the server actions need them —
 * Remix forbids importing `.server` modules into client code.
 */
export const CALL_OUTCOMES = [
  { value: "attempted", label: "Attempted (no outcome yet)" },
  { value: "reached", label: "Reached" },
  { value: "no_answer", label: "No answer" },
  { value: "confirmed", label: "Confirmed" },
  { value: "cancelled", label: "Cancelled" },
] as const;

export function isValidCallOutcome(value: string): boolean {
  return CALL_OUTCOMES.some((o) => o.value === value);
}
