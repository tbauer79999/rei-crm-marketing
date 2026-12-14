import type { SummaryCheck } from './checks';

// What the visitor still had wrong last time, per check. Kept in their own browser tab only; nothing is sent or stored by us.
export type Missed = Record<string, string[]>;

export function compareProgress(previous: Missed, checks: Pick<SummaryCheck, 'check' | 'status' | 'findings' | 'passed_ids'>[]): { fixed: Record<string, number>; next: Missed } {
  const fixed: Record<string, number> = {};
  const next: Missed = { ...previous };
  for (const c of checks) {
    if (c.status === 'gray') continue; // not judged this time: keep what we knew
    const n = (previous[c.check] ?? []).filter((id) => c.passed_ids.includes(id)).length;
    if (n > 0) fixed[c.check] = n;
    next[c.check] = c.findings.filter((f) => f.status === 'warn' || f.status === 'fail').map((f) => f.rule_id);
  }
  return { fixed, next };
}
