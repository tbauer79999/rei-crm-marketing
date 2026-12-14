import { whatBroke, type CheckResult } from './checks';
import { CHECK_LABELS, COPY, OFFER, SITE_ORIGIN } from './config';
import { outboundUrl, type Attribution } from './attribution';
import { guideFor, type FixGuide } from './fix-guides';
import { hasSharingGap, SHARING_CHECKLIST, SHARING_CLOSING, SHARING_RULES, SHARING_SENTENCE } from './privacy-gap';

const STATUS_WORD = { pass: 'Pass', warn: 'Warn', fail: 'Fail', gray: 'Not checked' } as const;

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

// Every warn or fail, in sections the visitor filled in, each section with its checklist. When the sharing gap is covered by the fix
// sentence at the top, those sharing rules are not repeated here.
type Issue = { rule_id: string; word: string; broke: string | null; quote: string; source: string; verified: string; evidence: string | null };
type IssueGroup = { label: string; issues: Issue[]; guide: FixGuide | null; single: string | null };

function issueGroups(checks: CheckResult[], sharingCovered: boolean): IssueGroup[] {
  const groups: IssueGroup[] = [];
  for (const c of checks) {
    if (c.reason === 'no_input') continue;
    const issues = c.findings
      .filter((f) => (f.status === 'warn' || f.status === 'fail') && !(sharingCovered && c.check === 'privacy_policy' && SHARING_RULES.has(f.rule_id)))
      .map((f) => ({ rule_id: f.rule_id, word: STATUS_WORD[f.status], broke: whatBroke(c.check, f, true), quote: f.official_quote, source: f.source_url, verified: f.verified_date, evidence: f.evidence || null }));
    if (issues.length > 0) groups.push({ label: CHECK_LABELS[c.check], issues, guide: guideFor(c.check), single: c.check === 'campaign_description' ? COPY.descriptionThin : null });
  }
  return groups;
}

function issuesText(groups: IssueGroup[], heading: string): string[] {
  if (groups.length === 0) return [];
  const out: string[] = [heading + ':', ''];
  for (const g of groups) {
    out.push(g.label);
    if (g.single) {
      out.push(`  ${g.single}`, '  Rules behind this:', ...g.issues.map((i) => `  ${i.rule_id}: ${i.source}`), '');
    }
    for (const i of g.single ? [] : g.issues) {
      out.push(`  [${i.word}] ${i.rule_id}`);
      if (i.broke) out.push(`  What broke it: ${i.broke}`);
      out.push(`  What the rule requires: "${i.quote}"`);
      out.push(`  Source: ${i.source} (verified ${i.verified})`);
      if (i.evidence) out.push(`  From your text: "${i.evidence}"`);
      out.push('');
    }
    if (g.guide) {
      out.push('  Checklist:', ...g.guide.checklist.map((t) => `  - ${t}`));
      if (g.guide.example) out.push(`  Example, replace the [brackets] with your own details: ${g.guide.example}`);
      out.push('');
    }
  }
  return out;
}

function guideHtml(g: FixGuide | null): string {
  if (!g) return '';
  const items = g.checklist.map((t) => `<li style="margin: 0 0 4px;">${esc(t)}</li>`).join('');
  const example = g.example
    ? `<p style="margin: 8px 0 4px; font-size: 14px; color: #64748b;">Example, replace the [brackets] with your own details:</p><p style="margin: 0 0 16px; padding: 10px 14px; border-left: 4px solid #6366f1; background-color: #f8fafc; font-size: 14px;">${esc(g.example)}</p>`
    : '';
  return `<p style="margin: 0 0 4px; font-size: 14px; font-weight: 600;">Checklist</p><ul style="margin: 0 0 12px; padding-left: 20px; font-size: 14px;">${items}</ul>${example}`;
}

function issuesHtml(groups: IssueGroup[], heading: string): string {
  if (groups.length === 0) return '';
  const body = groups
    .map(
      (g) =>
        `<p style="margin: 16px 0 6px; font-weight: 600;">${esc(g.label)}</p>` +
        (g.single
          ? `<p style="margin: 0 0 6px; font-size: 14px;">${esc(g.single)}</p><p style="margin: 0 0 14px; font-size: 13px; color: #64748b;">Rules behind this: ${g.issues.map((i) => `<a href="${esc(i.source)}" style="color: #4f46e5;">${esc(i.rule_id)}</a>`).join(', ')}</p>`
          : '') +
        (g.single ? [] : g.issues)
          .map(
            (i) =>
              `<div style="margin: 0 0 14px; padding: 10px 14px; border-left: 3px solid #e6c27a; background-color: #fafafa; font-size: 14px;">` +
              `<div style="font-weight: 600;">${esc(i.word)}: ${esc(i.rule_id)}</div>` +
              (i.broke ? `<div style="margin-top: 4px;">${esc(i.broke)}</div>` : '') +
              `<div style="margin-top: 4px; color: #475569;">The rule says: &ldquo;${esc(i.quote)}&rdquo;</div>` +
              `<div style="margin-top: 4px; color: #64748b;">Source: <a href="${esc(i.source)}" style="color: #4f46e5;">${esc(i.source)}</a> (verified ${esc(i.verified)})</div>` +
              (i.evidence ? `<div style="margin-top: 4px; color: #64748b;">From your text: &ldquo;${esc(i.evidence)}&rdquo;</div>` : '') +
              `</div>`,
          )
          .join('') +
        guideHtml(g.guide),
    )
    .join('');
  return `<p style="margin: 24px 0 4px; font-size: 17px; font-weight: 600;">${esc(heading)}</p>${body}`;
}

// Deliberately light: Gmail sorts banner-and-button emails into Promotions, where few people look. This reads like a normal note
// (small logo, plain text, plain links) so it is more likely to reach the Primary tab. Inline styles only, because email clients ignore the rest.
// Fixed copy and our own share link are used as is; everything that came from the visitor's text or the rulebook goes through esc().
function emailHtml(shareId: string, inner: string, closing: string): string {
  const LOGO = 'https://wuuqrdlfgkasnwydyvgk.supabase.co/storage/v1/object/public/branding/logo.png';
  const link = esc(shareUrl(shareId));
  return `<!DOCTYPE html>
<html>
<body style="margin: 0; padding: 24px; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Arial, sans-serif; color: #1e293b; font-size: 16px; line-height: 1.5; background-color: #ffffff;">
  <div style="max-width: 560px;">
    <img src="${LOGO}" alt="SurFox AI" width="90" style="display: block; margin: 0 0 20px;">
    ${inner}
    <p style="margin: 24px 0 20px;">Your result: <a href="${link}" style="color: #4f46e5;">${link}</a></p>
    ${closing}
    <p style="margin: 0; color: #94a3b8; font-size: 12px;">SurFox AI · <a href="mailto:sales@getsurfox.com?subject=Unsubscribe" style="color: #94a3b8;">Unsubscribe</a></p>
  </div>
</body>
</html>`;
}

function privacyFixHtml(): string {
  const items = SHARING_CHECKLIST.map((t) => `<li style="margin: 0 0 6px;">${esc(t)}</li>`).join('');
  return `<p style="margin: 0 0 12px;">Here's what to paste into your privacy policy:</p>
    <p style="margin: 0 0 20px; padding: 12px 16px; border-left: 4px solid #6366f1; background-color: #f8fafc;">${esc(SHARING_SENTENCE)}</p>
    <p style="margin: 0 0 8px;">Short checklist:</p>
    <ol style="margin: 0 0 20px; padding-left: 20px;">${items}</ol>`;
}

export function shareUrl(shareId: string): string {
  return `${SITE_ORIGIN}/tools/r/${shareId}`;
}

// The emailed report: sourced rules, the visitor's own excerpts, and the fixed checklists and examples from fix-guides.ts. Nothing in
// it is written for this visitor's business by the model.
export function buildReportEmail(args: { site: string | null; checks: CheckResult[]; shareId: string; attribution: Attribution }): { subject: string; text: string; html: string } {
  const { site, checks, shareId, attribution } = args;
  // Privacy gap: the fix sentence first, then every other issue (the page held those back until now).
  if (hasSharingGap(checks)) {
    const groups = issueGroups(checks, true);
    const closing = `<p style="margin: 0 0 8px; color: #64748b; font-size: 14px;">${esc(SHARING_CLOSING)}</p>`;
    return {
      subject: 'Your 10DLC privacy fix',
      text: [
        "Here's what to paste into your privacy policy:",
        '',
        SHARING_SENTENCE,
        '',
        'Short checklist:',
        ...SHARING_CHECKLIST.map((t, i) => `${i + 1}. ${t}`),
        '',
        ...issuesText(groups, 'Everything else we found'),
        `Your result: ${shareUrl(shareId)}`,
        '',
        SHARING_CLOSING,
      ].join('\n'),
      html: emailHtml(shareId, privacyFixHtml() + issuesHtml(groups, 'Everything else we found'), closing),
    };
  }
  const groups = issueGroups(checks, false);
  const title = `Your 10DLC registration check${site ? ` for ${site}` : ''}`;
  const summary = checks.filter((c) => c.reason !== 'no_input').map((c) => `${CHECK_LABELS[c.check]}: ${STATUS_WORD[c.status]}`);
  const demo = outboundUrl(OFFER.primaryPath, attribution, site);
  // The site name is visitor input, so the HTML version does not repeat it.
  const inner =
    `<p style="margin: 0 0 12px;">Your 10DLC registration check:</p>` +
    `<p style="margin: 0 0 12px;">${summary.map(esc).join('<br>')}</p>` +
    issuesHtml(groups, 'What to fix');
  const closing = `<p style="margin: 0 0 8px;"><a href="${esc(outboundUrl(OFFER.primaryPath, attribution))}" style="color: #4f46e5;">${esc(OFFER.primaryLabel)}</a></p><p style="margin: 0 0 8px; color: #64748b; font-size: 14px;">${esc(OFFER.emailClosingLine)}</p>`;
  return {
    subject: title,
    text: [title, '', ...summary, '', ...issuesText(groups, 'What to fix'), `Your result: ${shareUrl(shareId)}`, `${OFFER.primaryLabel}: ${demo}`, '', OFFER.emailClosingLine].join('\n'),
    html: emailHtml(shareId, inner, closing),
  };
}

export function buildQueuedFailureEmail(site: string): { subject: string; text: string } {
  return {
    subject: `We could not read ${site}`,
    text: [
      `Website scans are back, but we could not read ${site} this time.`,
      '',
      `You can paste your text into the checker instead: ${SITE_ORIGIN}/tools`,
      '',
      OFFER.emailClosingLine,
    ].join('\n'),
  };
}
