import type { SummaryCheck } from './checks';

// What the visitor still had wrong last time, per check. Kept in their own browser tab only; nothing is sent or stored by us.
export type Missed = Record<string, string[]>;

const COMMON = new Set(['that', 'this', 'with', 'from', 'your', 'will', 'they', 'their', 'have', 'been', 'when', 'them', 'text', 'texts', 'message', 'messages', 'send', 'sends']);
const words = (s: string) => new Set((s.toLowerCase().match(/[a-z0-9]{4,}/g) ?? []).filter((w) => !COMMON.has(w)));

// True when most of the shorter text's words are still in the other one. A rewrite that adds detail passes; a different business does not.
export function isEdit(before: string, after: string): boolean {
  const a = words(before);
  const b = words(after);
  const smaller = Math.min(a.size, b.size);
  if (smaller === 0) return false;
  return [...a].filter((w) => b.has(w)).length / smaller >= 0.6;
}

export function compareProgress(
  previous: Missed,
  checks: Pick<SummaryCheck, 'check' | 'status' | 'findings' | 'passed_ids'>[],
  comparable: (check: string) => boolean = () => true,
): { fixed: Record<string, number>; next: Missed } {
  const fixed: Record<string, number> = {};
  const next: Missed = { ...previous };
  for (const c of checks) {
    if (c.status === 'gray') continue; // not judged this time: keep what we knew
    const n = comparable(c.check) ? (previous[c.check] ?? []).filter((id) => c.passed_ids.includes(id)).length : 0;
    if (n > 0) fixed[c.check] = n;
    next[c.check] = c.findings.filter((f) => f.status === 'warn' || f.status === 'fail').map((f) => f.rule_id);
  }
  return { fixed, next };
}
