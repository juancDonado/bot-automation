/** Express default when TRUST_PROXY is unset: proxies on loopback and private networks. */
const PRIVATE_NETWORKS = 'loopback, linklocal, uniquelocal';

/**
 * Express `trust proxy` value from TRUST_PROXY. Behind Caddy (or the Vite dev
 * proxy) req.ip is the proxy's address unless the proxy is trusted, which
 * would make the per-IP login limit one shared bucket for every user.
 * "false" turns it off (app exposed directly), a number is a hop count,
 * anything else is a list of addresses/subnets.
 */
export function trustProxySetting(raw: string | undefined): string | number | boolean {
  const value = raw?.trim();
  if (!value) return PRIVATE_NETWORKS;
  if (value === 'false') return false;
  if (/^\d+$/.test(value)) return Number(value);
  return value;
}
