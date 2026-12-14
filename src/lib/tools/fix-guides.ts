import type { CheckId } from './config';

// Fixed, approved wording only. These go in the emailed report for a section that warned or failed. They are the same for every
// visitor: the model never writes or changes any of it. Privacy has its own sentence and checklist in privacy-gap.ts.
export type FixGuide = { checklist: string[]; example?: string };

const GUIDES: Partial<Record<CheckId, FixGuide>> = {
  business_type: {
    checklist: [
      'Read the source linked above before you file or pay any registration fee.',
      'Make sure your website says plainly what your business does.',
    ],
  },
  campaign_description: {
    checklist: [
      'Say who gets your texts and how they signed up.',
      'Say what the texts are about and how often you send them.',
      'Make it match your website and your sample messages.',
    ],
    example: '[Business name] sends [type of messages] about [topic] to people who [how they signed up]. Messages are sent [how often].',
  },
  sample_messages: {
    checklist: [
      'Start each message with your business name.',
      'Include "Reply STOP to opt out" in at least one sample.',
      'Put the parts that change in [brackets].',
      'Do not use public link shorteners such as bit.ly or tinyurl.',
    ],
    example: '[Business name]: Hi [first name], this is about your [request]. Reply STOP to opt out.',
  },
  opt_in_wording: {
    checklist: [
      'Name your business and what you will text about.',
      'State message frequency and that message and data rates may apply.',
      'Tell people to reply STOP to opt out and HELP for help.',
      'Use a checkbox that starts unchecked and is not required.',
      'Link your privacy policy and terms next to it.',
    ],
    example:
      'I agree to receive text messages from [Business name] about [what you will text about] at the number provided. Message frequency varies. Message and data rates may apply. Reply STOP to opt out or HELP for help. Consent is not a condition of purchase.',
  },
};

export const guideFor = (check: CheckId): FixGuide | null => GUIDES[check] ?? null;
