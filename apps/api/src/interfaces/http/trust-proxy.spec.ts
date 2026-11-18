import { trustProxySetting } from './trust-proxy';

describe('trustProxySetting', () => {
  it('trusts proxies on private networks by default (Caddy, the Vite dev proxy, Docker)', () => {
    expect(trustProxySetting(undefined)).toBe('loopback, linklocal, uniquelocal');
    expect(trustProxySetting('')).toBe('loopback, linklocal, uniquelocal');
  });

  it('can be turned off when the app faces the internet directly', () => {
    expect(trustProxySetting('false')).toBe(false);
  });

  it('accepts a hop count', () => {
    expect(trustProxySetting('1')).toBe(1);
  });

  it('accepts explicit addresses or subnets', () => {
    expect(trustProxySetting('10.0.0.5, 172.18.0.0/16')).toBe('10.0.0.5, 172.18.0.0/16');
  });
});
