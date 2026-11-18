import { createHmac } from 'node:crypto';
import { verifyMetaSignature } from './meta-signature.util';

const APP_SECRET = 'test_app_secret';
const BODY = '{"object":"whatsapp_business_account","entry":[]}';

function sign(body: string, secret = APP_SECRET): string {
  return `sha256=${createHmac('sha256', secret).update(body, 'utf8').digest('hex')}`;
}

describe('verifyMetaSignature', () => {
  it('accepts the HMAC-SHA256 of the raw body keyed by the app secret', () => {
    expect(verifyMetaSignature(BODY, sign(BODY), APP_SECRET)).toBe(true);
  });

  it('rejects a signature computed with another secret', () => {
    expect(verifyMetaSignature(BODY, sign(BODY, 'other_secret'), APP_SECRET)).toBe(false);
  });

  it('rejects a signature over a different body', () => {
    expect(verifyMetaSignature(BODY, sign(`${BODY} `), APP_SECRET)).toBe(false);
  });

  it('rejects a header without the sha256= prefix', () => {
    expect(verifyMetaSignature(BODY, sign(BODY).replace('sha256=', ''), APP_SECRET)).toBe(false);
  });

  it('rejects a truncated signature without throwing', () => {
    expect(verifyMetaSignature(BODY, sign(BODY).slice(0, 20), APP_SECRET)).toBe(false);
  });

  it('rejects the raw secret pasted as the header', () => {
    expect(verifyMetaSignature(BODY, `sha256=${APP_SECRET}`, APP_SECRET)).toBe(false);
  });
});
