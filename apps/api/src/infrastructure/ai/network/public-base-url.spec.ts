import { assertPublicBaseUrl, baseUrlCheck, isPrivateAddress, UnsafeBaseUrlError } from './public-base-url';

const resolvesTo =
  (...ips: string[]) =>
  (): Promise<string[]> =>
    Promise.resolve(ips);

describe('isPrivateAddress', () => {
  it.each(['10.0.0.5', '127.0.0.1', '169.254.169.254', '172.16.4.1', '192.168.1.1', '100.64.0.1', '0.0.0.0'])(
    'flags the internal IPv4 address %s',
    (ip) => {
      expect(isPrivateAddress(ip)).toBe(true);
    },
  );

  it.each(['::1', '::', 'fd12:3456::1', 'fe80::1', '::ffff:192.168.1.1'])(
    'flags the internal IPv6 address %s',
    (ip) => {
      expect(isPrivateAddress(ip)).toBe(true);
    },
  );

  it.each(['8.8.8.8', '93.184.216.34', '2606:4700::1', '172.32.0.1'])('lets the public address %s through', (ip) => {
    expect(isPrivateAddress(ip)).toBe(false);
  });
});

describe('assertPublicBaseUrl', () => {
  it('requires https', async () => {
    await expect(
      assertPublicBaseUrl('http://api.example.com/v1', { allowPrivate: false, lookup: resolvesTo('93.184.216.34') }),
    ).rejects.toBeInstanceOf(UnsafeBaseUrlError);
  });

  it('rejects a public-looking host that resolves to the internal network', async () => {
    await expect(
      assertPublicBaseUrl('https://interno.miempresa.com', { allowPrivate: false, lookup: resolvesTo('10.0.0.5') }),
    ).rejects.toBeInstanceOf(UnsafeBaseUrlError);
  });

  it('rejects when any of the resolved addresses is internal', async () => {
    await expect(
      assertPublicBaseUrl('https://mixed.example.com', {
        allowPrivate: false,
        lookup: resolvesTo('93.184.216.34', '127.0.0.1'),
      }),
    ).rejects.toBeInstanceOf(UnsafeBaseUrlError);
  });

  it('accepts a public https URL', async () => {
    await expect(
      assertPublicBaseUrl('https://ollama.miempresa.com/v1', {
        allowPrivate: false,
        lookup: resolvesTo('93.184.216.34'),
      }),
    ).resolves.toBeUndefined();
  });

  it('allows a local server in development', async () => {
    await expect(
      assertPublicBaseUrl('http://localhost:11434/v1', { allowPrivate: true, lookup: resolvesTo('127.0.0.1') }),
    ).resolves.toBeUndefined();
  });

  it('rejects something that is not a URL', async () => {
    await expect(assertPublicBaseUrl('not a url', { allowPrivate: true })).rejects.toBeInstanceOf(UnsafeBaseUrlError);
  });
});

describe('baseUrlCheck', () => {
  it('re-resolves the host on every call, so a record that changes later is caught', async () => {
    const lookup = jest
      .fn<Promise<string[]>, [string]>()
      .mockResolvedValueOnce(['93.184.216.34'])
      .mockResolvedValueOnce(['10.0.0.5']);
    const check = baseUrlCheck('https://ollama.miempresa.com/v1', { allowPrivate: false, lookup });

    await expect(check()).resolves.toBeUndefined();
    // A non-retryable engine error: the worker does not retry it and the tenant's last error records it.
    await expect(check()).rejects.toMatchObject({ name: 'AIEngineError', retryable: false });
    expect(lookup).toHaveBeenCalledTimes(2);
  });
});

describe('addresses that reach IPv4 through IPv6 or are reserved', () => {
  it.each(['64:ff9b::a00:5', '2002:a00:5::1', 'fec0::1', '198.18.0.1', '240.0.0.1'])('flags %s', (ip) => {
    expect(isPrivateAddress(ip)).toBe(true);
  });
});

describe('a host that does not resolve', () => {
  it('is rejected as an unsafe URL (not an unexpected error)', async () => {
    await expect(
      assertPublicBaseUrl('https://typo.miempresa.invalid/v1', {
        allowPrivate: false,
        lookup: () => Promise.reject(new Error('getaddrinfo ENOTFOUND typo.miempresa.invalid')),
      }),
    ).rejects.toBeInstanceOf(UnsafeBaseUrlError);
  });

  it('fails the engine without retries, so it is recorded as the last error', async () => {
    const check = baseUrlCheck('https://typo.miempresa.invalid/v1', {
      allowPrivate: false,
      lookup: () => Promise.reject(new Error('getaddrinfo ENOTFOUND')),
    });

    await expect(check()).rejects.toMatchObject({ name: 'AIEngineError', retryable: false });
  });
});
