// The privacy-policy rules that all describe one gap: no statement that mobile numbers / SMS opt-in data are not sold or shared.
// Shared by the results screen and the unlock email so both say the same thing.
export const SHARING_RULES = new Set(['R6-Q2', 'R6-Q3', 'R6-Q6', 'R6-Q7', 'R6-Q8', 'R6-Q9', 'BW-29', 'BW-30']);
export const SHARING_MISS = "Missing: say you don't sell or share mobile numbers or SMS opt-in data with third parties.";
export const SHARING_SENTENCE = 'We do not sell or share your SMS opt-in data or personal information with third parties for marketing purposes.';
export const SHARING_CHECKLIST = [
  'Add that sentence to your privacy policy.',
  'Remove any line that says you share or sell mobile numbers or SMS opt-in data.',
  'Publish the page and re-check the URL on getsurfox.com/tools.',
  'Keep the policy linked from your SMS opt-in / CTA.',
];
export const SHARING_CLOSING = 'SurFox AI diagnoses 10DLC gaps. It does not file or fix registration for you.';

// Only the rules that are directly about saying you do not share. The rest of SHARING_RULES is folded in once one of these misses.
export const NO_SHARING_RULES = ['R6-Q6', 'R6-Q3', 'BW-29', 'BW-30', 'R6-Q9'];

export const needsFix = (status: string) => status === 'warn' || status === 'fail';

export function hasSharingGap(checks: { check: string; findings: { rule_id: string; status: string }[] }[]): boolean {
  return checks.some((c) => c.check === 'privacy_policy' && c.findings.some((f) => needsFix(f.status) && NO_SHARING_RULES.includes(f.rule_id)));
}
