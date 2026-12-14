import dns from 'node:dns/promises';
import net from 'node:net';
import { isPrivateHost } from '../utils/urlSafety.js';

const MAX_REDIRECTS = 5;
const USER_AGENT = 'PulseBoard/1.0 (uptime monitor)';

// The network functions the probe uses. Tests replace these with fakes so they
// never touch the real internet.
export const network = {
  fetch: (...args) => fetch(...args),
  lookup: (hostname) => dns.lookup(hostname, { all: true }),
};

class BlockedAddressError extends Error {}

// SSRF guard at request time. Validation already rejected private hostnames when
// the monitor was saved, but a public domain can point (or later be re-pointed)
// at a private IP, and a redirect can send us anywhere. So every hop is checked.
async function assertPublicUrl(url) {
  const { protocol, hostname } = new URL(url);
  if (protocol !== 'http:' && protocol !== 'https:') {
    throw new BlockedAddressError(`Blocked non-HTTP URL (${protocol})`);
  }
  if (isPrivateHost(hostname)) {
    throw new BlockedAddressError(`Blocked private address ${hostname}`);
  }
  const host = hostname.replace(/^\[|\]$/g, '');
  if (net.isIP(host)) return; // a public IP literal, already checked above

  const addresses = await network.lookup(hostname);
  if (addresses.some(({ address }) => isPrivateHost(address))) {
    throw new BlockedAddressError(`Blocked: ${hostname} resolves to a private address`);
  }
}

// Turns low-level errors into a short reason shown in the UI.
function describeError(err, timeoutMs) {
  if (err instanceof BlockedAddressError) return err.message;
  if (err.name === 'AbortError' || err.name === 'TimeoutError') {
    return `Timed out after ${timeoutMs} ms`;
  }
  const code = err.code ?? err.cause?.code;
  const reasons = {
    ENOTFOUND: 'DNS lookup failed (host not found)',
    EAI_AGAIN: 'DNS lookup failed (temporary)',
    ECONNREFUSED: 'Connection refused',
    ECONNRESET: 'Connection reset',
    ETIMEDOUT: 'Connection timed out',
    CERT_HAS_EXPIRED: 'SSL certificate has expired',
    DEPTH_ZERO_SELF_SIGNED_CERT: 'Self-signed SSL certificate',
    ERR_TLS_CERT_ALTNAME_INVALID: 'SSL certificate does not match the host',
  };
  return reasons[code] ?? err.cause?.message ?? err.message ?? 'Request failed';
}

// Follows redirects by hand (max 5) so each new location goes through the SSRF
// check. If the user expects a redirect status (e.g. 301), we stop there instead.
async function requestFollowingRedirects(monitor, signal) {
  let url = monitor.url;

  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    await assertPublicUrl(url);

    const res = await network.fetch(url, {
      method: monitor.method,
      redirect: 'manual',
      signal,
      headers: { 'User-Agent': USER_AGENT },
    });
    // We only need the status code, so don't download the body.
    await res.body?.cancel().catch(() => {});

    const location = res.headers.get('location');
    const isRedirect = res.status >= 300 && res.status < 400 && location;
    if (!isRedirect || res.status === monitor.expectedStatus) return res.status;

    url = new URL(location, url).toString(); // location may be relative
  }
  throw new Error(`Too many redirects (more than ${MAX_REDIRECTS})`);
}

// Checks one URL. Never throws: every failure becomes { ok: false, error }.
export async function probe(monitor) {
  const controller = new AbortController();
  let timer;
  // One deadline for the whole check: DNS lookups, every redirect hop and the requests.
  // Aborting only cancels fetch(); Node's dns.lookup can't be cancelled, so the race
  // makes sure we stop waiting for it anyway. (Code0 Bug Hunter finding #6: a hung
  // DNS lookup used to block the scheduler forever.)
  const deadline = new Promise((resolve, reject) => {
    timer = setTimeout(() => {
      controller.abort();
      reject(Object.assign(new Error('Timed out'), { name: 'TimeoutError' }));
    }, monitor.timeoutMs);
  });
  const started = performance.now();

  try {
    const statusCode = await Promise.race([
      requestFollowingRedirects(monitor, controller.signal),
      deadline,
    ]);
    const responseTimeMs = Math.round(performance.now() - started);
    const ok = statusCode === monitor.expectedStatus;
    return {
      ok,
      statusCode,
      responseTimeMs,
      error: ok ? null : `Expected status ${monitor.expectedStatus}, got ${statusCode}`,
    };
  } catch (err) {
    return {
      ok: false,
      statusCode: null,
      responseTimeMs: null,
      error: describeError(err, monitor.timeoutMs),
    };
  } finally {
    clearTimeout(timer);
  }
}
