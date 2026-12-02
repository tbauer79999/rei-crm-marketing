import { NextRequest } from 'next/server';
import { forward } from '../_proxy';

export const runtime = 'nodejs';
export const maxDuration = 30;

// Step 2: the text code. Only the right code starts the build of the visitor's workspace.
export async function POST(req: NextRequest) {
  const b = await req.json().catch(() => ({}));
  // Who sent them (the same cookies the pricing page's checkout reads), kept with the demo so an upgrade from inside it is still credited.
  const cookie = (name: string) => req.cookies.get(name)?.value || undefined;
  return forward(req, '/verify', {
    method: 'POST',
    body: { token: b?.token, phone: b?.phone, code: b?.code, affiliate_code: cookie('surfox_aff'), referral_code: cookie('surfox_ref'), click_id: cookie('surfox_click_id') },
  });
}
