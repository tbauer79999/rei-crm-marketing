import { PASTE_CHECKS, type CheckId } from './config';

// People paste the text message they plan to send into every box. A message is not a policy, a form or a description, so grading it
// there gives a wall of meaningless Fails. It is checked as a sample message only, and the visitor is told. Runs in the browser too.
export type SortedPaste = { inputs: Partial<Record<CheckId, string>>; misplaced: CheckId[] };

const GREETING = /^([^:\n]{1,40}:\s*)?(hi|hey|hello)\b/i; // "Hi Maria" or "Acme: Hi Maria"
const NAME_SLOT = /[{[]\s*(first[ _]?)?name\s*[}\]]/i;
const SHORT = 600; // a text message, not a page

export function sortPaste(paste: Partial<Record<CheckId, unknown>>, maxChars = 20_000): SortedPaste {
  const inputs: SortedPaste['inputs'] = {};
  for (const k of PASTE_CHECKS) {
    const v = paste[k];
    if (typeof v !== 'string') continue;
    const t = v.replace(/\u0000/g, '').trim().slice(0, maxChars);
    if (t) inputs[k] = t;
  }
  const sample = inputs.sample_messages;
  const misplaced: CheckId[] = [];
  const moved: string[] = [];
  for (const k of PASTE_CHECKS) {
    const t = inputs[k];
    if (k === 'sample_messages' || !t || t.length >= SHORT) continue;
    if (t !== sample && !GREETING.test(t) && !NAME_SLOT.test(t)) continue;
    misplaced.push(k);
    if (t !== sample && !moved.includes(t)) moved.push(t);
    delete inputs[k];
  }
  if (moved.length) inputs.sample_messages = [sample, ...moved].filter(Boolean).join('\n\n');
  return { inputs, misplaced };
}
