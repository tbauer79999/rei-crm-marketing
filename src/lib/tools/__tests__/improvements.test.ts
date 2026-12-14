import assert from 'node:assert/strict';
import test from 'node:test';
import { runChecks, summarize } from '../checks';
import { BUSINESS_TYPE_RULE_IDS } from '../config';
import { loadRulebook } from '../content-gate';
import { sortPaste } from '../paste';
import { compareProgress, isEdit } from '../progress';
import { buildReportEmail } from '../report';
import { inputsFromPaste, scanWebsite } from '../scan';
import { client, ids, verdictJson } from './helpers';

const rb = loadRulebook();
assert.ok(rb.ok);
const rulebook = rb.data;
const attribution = { src: null, aff: null, referrer: null, landing: null };
const email = (checks: Parameters<typeof buildReportEmail>[0]['checks']) => buildReportEmail({ site: 'example.com', checks, shareId: 'x', attribution });
const SENTENCE = 'We do not sell or share your SMS opt-in data';

test('every business-type rule id exists in the live rulebook', () => {
  for (const id of BUSINESS_TYPE_RULE_IDS) assert.ok(rulebook.rules.some((r) => r.rule_id === id && r.check === 'other'), id);
});

test('a Fail on a no-sharing rule sends the fix sentence, the same as a Warn', async () => {
  for (const status of ['warn', 'fail'] as const) {
    const run = await runChecks({ inputs: { privacy_policy: 'text' }, rulebook, client: client({ status }) });
    const m = email(run.checks);
    assert.equal(m.subject, 'Your 10DLC privacy fix', status);
    assert.ok(m.text.includes(SENTENCE) && m.html.includes(SENTENCE), status);
  }
});

test('a policy that only misses a link rule is not told it is missing the sentence', async () => {
  const c = client({ reply: (req) => JSON.stringify({ findings: ids(req).map((rule_id) => ({ rule_id, status: ['R6-Q1', 'R6-Q8'].includes(rule_id) ? 'fail' : 'pass', evidence: null })) }) });
  const run = await runChecks({ inputs: { privacy_policy: 'text' }, rulebook, client: c });
  const m = email(run.checks);
  assert.ok(!m.text.includes(SENTENCE));
  assert.ok(m.text.includes('R6-Q1'));
});

test('a section without a privacy gap gets its checklist and example, and passed rules are left out', async () => {
  const c = client({ reply: (req) => JSON.stringify({ findings: ids(req).map((rule_id, i) => ({ rule_id, status: i === 0 ? 'fail' : 'pass', evidence: null })) }) });
  const run = await runChecks({ inputs: { opt_in_wording: 'text' }, rulebook, client: c });
  const m = email(run.checks);
  assert.ok(m.text.includes('Checklist:') && m.text.includes('[Business name]'));
  assert.ok(m.html.includes('Use a checkbox that starts unchecked'));
  assert.equal(m.text.split('What the rule requires').length - 1, 1);
});

test('business type only warns with words to point at, and never fails', async () => {
  const text = 'We broker merchant cash advances from funding partners.';
  const reply = (evidence: string | null) =>
    client({ reply: (req) => (req.system.startsWith('You are told') ? JSON.stringify({ findings: ids(req).map((rule_id) => ({ rule_id, status: rule_id === 'R15-Q10' ? 'fail' : 'pass', evidence: rule_id === 'R15-Q10' ? evidence : null })) }) : verdictJson(req)) });
  const withWords = await runChecks({ inputs: { business_type: text }, rulebook, client: reply('broker merchant cash advances') });
  const without = await runChecks({ inputs: { business_type: text }, rulebook, client: reply(null) });
  assert.equal(withWords.checks.find((c) => c.check === 'business_type')!.status, 'warn');
  assert.equal(without.checks.find((c) => c.check === 'business_type')!.status, 'pass');
  const shown = summarize(withWords.checks).find((c) => c.check === 'business_type')!;
  assert.deepEqual(shown.findings.map((f) => f.rule_id), ['R15-Q10']);
  assert.ok(!JSON.stringify(shown).includes('merchant cash'), 'the share link carries none of the visitor text');
});

test('a website scan grades business type from the home page, not a campaign description', async () => {
  const body = Buffer.from(`<html><body>${'We broker business loans. '.repeat(20)}</body></html>`);
  const out = await scanWebsite('example.com', { resolve: async () => ['93.184.216.34'], transport: async () => ({ status: 200, headers: { 'content-type': 'text/html' }, body }) });
  assert.equal(out.inputs.campaign_description, undefined);
  assert.ok(out.inputs.business_type?.includes('business loans'));
});

test('pasted text cannot set business type directly, and it is read from the description and samples', () => {
  assert.equal(inputsFromPaste({ business_type: 'anything' } as never).business_type, undefined);
  assert.equal(inputsFromPaste({ campaign_description: 'a', sample_messages: 'b' }).business_type, 'a\n\nb');
  assert.equal(inputsFromPaste({ privacy_policy: 'p' }).business_type, undefined);
});

test('progress counts only rules that were wrong before and pass now', () => {
  const check = (failing: string[], passed: string[]) => [{ check: 'opt_in_wording' as const, status: 'fail' as const, passed_ids: passed, findings: failing.map((rule_id) => ({ rule_id, status: 'fail' as const, official_quote: '', source_url: '', verified_date: '' })) }];
  const first = compareProgress({}, check(['a', 'b', 'c'], []));
  assert.deepEqual(first.fixed, {});
  const second = compareProgress(first.next, check(['c'], ['a', 'd']));
  assert.deepEqual(second.fixed, { opt_in_wording: 1 }); // 'b' was not judged this time, so it is not claimed as fixed
});

test('the description is not scored on rules it cannot show, and its warnings arrive in the email as one message', async () => {
  const run = await runChecks({ inputs: { campaign_description: 'We text people.' }, rulebook, client: client({ status: 'warn' }) });
  const c = run.checks.find((x) => x.check === 'campaign_description')!;
  assert.ok(c.findings.length > 0 && !c.findings.some((f) => ['R8-Q6', 'BW-2'].includes(f.rule_id)));
  const m = email(run.checks);
  assert.equal(m.text.split('needs more detail').length - 1, 1);
  assert.ok(!m.text.includes('only partly meets'));
  assert.ok(m.html.includes('Rules behind this'));
});

test('a different business is not an edit; a fuller rewrite of the same one is', () => {
  const broker = 'We match business owners with merchant cash advances and business loans from funding partners.';
  assert.equal(isEdit(broker, 'We are a family dental office. We text patients appointment reminders.'), false);
  assert.equal(isEdit(broker, broker + ' Owners sign up on our website and get two or three updates about their application.'), true);
  assert.equal(isEdit('', broker), false);
});

test('a text message pasted into every box is checked as a message only', () => {
  const msg = 'Power Max E: Hi Maria, your business may fit a different type of financing. Reply STOP to opt out.';
  const r = sortPaste({ campaign_description: msg, sample_messages: msg, opt_in_wording: msg, privacy_policy: msg });
  assert.equal(r.inputs.sample_messages, msg);
  assert.deepEqual(r.misplaced, ['campaign_description', 'opt_in_wording', 'privacy_policy']);
  assert.equal(r.inputs.privacy_policy, undefined);
  const alone = sortPaste({ opt_in_wording: "Hi {name}, it's Alex. Reply STOP to opt out." });
  assert.ok(alone.inputs.sample_messages && !alone.inputs.opt_in_wording);
});

test('real opt-in wording, descriptions and policies stay where they were put', () => {
  const real = {
    opt_in_wording: 'I agree to receive text messages from Acme. Message and data rates may apply. Reply STOP to opt out.',
    campaign_description: 'Acme sends appointment reminders to patients who signed up on our website.',
    privacy_policy: 'We do not sell or share your SMS opt-in data with third parties.',
  };
  const r = sortPaste(real);
  assert.deepEqual(r.misplaced, []);
  assert.deepEqual(r.inputs, real);
});
