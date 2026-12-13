import net from 'node:net';

// The server itself fetches every monitored URL. Without this check, a user could
// make it request internal addresses (localhost services, the cloud metadata
// endpoint at 169.254.169.254, private network hosts). That attack is called SSRF.
const BLOCKED_HOSTNAMES = new Set(['localhost', 'metadata.google.internal']);

function isPrivateIPv4(ip) {
  const [a, b] = ip.split('.').map(Number);
  return (
    a === 0 || // "this network"
    a === 10 || // private
    a === 127 || // loopback
    (a === 100 && b >= 64 && b <= 127) || // carrier-grade NAT
    (a === 169 && b === 254) || // link-local, includes cloud metadata
    (a === 172 && b >= 16 && b <= 31) || // private
    (a === 192 && b === 168) // private
  );
}

function isPrivateIPv6(ip) {
  return (
    ip === '::' ||
    ip === '::1' || // loopback
    ip.startsWith('fc') ||
    ip.startsWith('fd') || // unique local
    ip.startsWith('fe80') || // link-local
    ip.startsWith('::ffff:') // IPv4-mapped, could hide a private IPv4
  );
}

// `hostname` should come from `new URL(...)`, which already normalises tricks
// like http://2130706433/ into 127.0.0.1.
export function isPrivateHost(hostname) {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, ''); // IPv6 comes as [::1]

  if (BLOCKED_HOSTNAMES.has(host) || host.endsWith('.localhost') || host.endsWith('.internal')) {
    return true;
  }
  if (net.isIPv4(host)) return isPrivateIPv4(host);
  if (net.isIPv6(host)) return isPrivateIPv6(host);
  return false;
}
