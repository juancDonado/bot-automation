import { promises as dns } from 'node:dns';
import { BlockList, isIP } from 'node:net';
import { AIEngineError } from '../../../domain';

/**
 * A tenant can point its AI engine at its own server (Ollama, any OpenAI-compatible
 * endpoint). Without this guard our server would call whatever host the tenant types
 * — including our own internal network or the cloud metadata endpoint (SSRF).
 */
export class UnsafeBaseUrlError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'UnsafeBaseUrlError';
  }
}

const INTERNAL = new BlockList();
for (const [network, prefix] of [
  ['0.0.0.0', 8],
  ['10.0.0.0', 8],
  ['100.64.0.0', 10],
  ['127.0.0.0', 8],
  ['169.254.0.0', 16],
  ['172.16.0.0', 12],
  ['192.168.0.0', 16],
  ['198.18.0.0', 15],
  ['240.0.0.0', 4],
] as const) {
  INTERNAL.addSubnet(network, prefix, 'ipv4');
}
INTERNAL.addAddress('::', 'ipv6');
INTERNAL.addAddress('::1', 'ipv6');
INTERNAL.addSubnet('fc00::', 7, 'ipv6');
INTERNAL.addSubnet('fe80::', 10, 'ipv6');
INTERNAL.addSubnet('fec0::', 10, 'ipv6');
// IPv6 forms that reach IPv4 (NAT64, 6to4) could reach the internal IPv4 network.
INTERNAL.addSubnet('64:ff9b::', 96, 'ipv6');
INTERNAL.addSubnet('2002::', 16, 'ipv6');

const IPV4_MAPPED = /^::ffff:(\d{1,3}(?:\.\d{1,3}){3})$/i;

/** Loopback, private, link-local, CGNAT and cloud-metadata addresses, IPv4 or IPv6. */
export function isPrivateAddress(ip: string): boolean {
  const mapped = IPV4_MAPPED.exec(ip)?.[1];
  if (mapped !== undefined) return isPrivateAddress(mapped);
  const version = isIP(ip);
  if (version === 0) return true; // not an address: never trust it
  return INTERNAL.check(ip, version === 4 ? 'ipv4' : 'ipv6');
}

type Lookup = (host: string) => Promise<string[]>;

const systemLookup: Lookup = async (host) =>
  (await dns.lookup(host, { all: true, verbatim: true })).map((entry) => entry.address);

export interface BaseUrlGuardOptions {
  /** Development only (`AI_ALLOW_PRIVATE_BASE_URLS=true`): local servers over plain http. */
  readonly allowPrivate: boolean;
  readonly lookup?: Lookup;
}

/** Throws `UnsafeBaseUrlError` unless the URL is https and every address its host resolves to is public. */
export async function assertPublicBaseUrl(url: string, options: BaseUrlGuardOptions): Promise<void> {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    throw new UnsafeBaseUrlError(`"${url}" is not a valid URL.`);
  }
  if (options.allowPrivate) return;
  if (parsed.protocol !== 'https:') {
    throw new UnsafeBaseUrlError('The base URL must use https://.');
  }
  const host = parsed.hostname.replace(/^\[|\]$/g, '');
  let addresses: string[];
  try {
    addresses = isIP(host) ? [host] : await (options.lookup ?? systemLookup)(host);
  } catch {
    throw new UnsafeBaseUrlError(`The base URL host "${host}" does not resolve.`);
  }
  if (addresses.length === 0 || addresses.some(isPrivateAddress)) {
    throw new UnsafeBaseUrlError(`The base URL host "${host}" is not a public address.`);
  }
}

/**
 * Check to run before every request to a tenant-supplied server: re-resolving the host
 * each time means a DNS record changed after the configuration was saved (DNS rebinding)
 * still cannot reach the internal network.
 */
export function baseUrlCheck(baseUrl: string, options: BaseUrlGuardOptions): () => Promise<void> {
  return async () => {
    try {
      await assertPublicBaseUrl(baseUrl, options);
    } catch (error) {
      // Not retryable: the configuration has to change. Recorded as the tenant's last error.
      if (error instanceof UnsafeBaseUrlError) throw new AIEngineError(error.message, false);
      throw error;
    }
  };
}
