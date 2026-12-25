// Standalone demo of the behaviour asked for in hiero-ledger/solo issue 6371.
// Public info only. Not Solo code. Plain JS, no dependencies.

const AUTH_OR_MISSING = [
  /not found/i, /manifest unknown/i, /pull access denied/i,
  /requested access to the resource is denied/i, /insufficient_scope/i,
  /unauthorized/i, /authentication required/i, /invalid reference format/i,
];

// The new group from the issue: proxy, TLS and network failures.
const PROXY_TLS_NETWORK = [
  /x509: certificate signed by unknown authority/i, /tls: failed to verify certificate/i,
  /proxyconnect tcp/i, /i\/o timeout/i, /no such host/i, /failed to do request/i,
];

/** Returns 'auth-or-missing' | 'proxy-tls-network' | 'unknown'. */
export function classifyImagePullMessage(message) {
  const text = message ?? '';
  if (AUTH_OR_MISSING.some(p => p.test(text))) return 'auth-or-missing';
  if (PROXY_TLS_NETWORK.some(p => p.test(text))) return 'proxy-tls-network';
  return 'unknown';
}

/** Fatal after the 3-strike streak when the cause is known and will not fix itself. */
export function isFatalImagePull(message) {
  return classifyImagePullMessage(message) !== 'unknown';
}

/** Registry host of an image reference. Docker Hub when no host is given. */
export function registryHost(image) {
  const first = image.split('/')[0];
  const hasHost = image.includes('/') && (first.includes('.') || first.includes(':') || first === 'localhost');
  return hasHost ? first : 'docker.io';
}

/** One message with pod, container, image, registry host, reason and a hint. */
export function describeImagePullFailure({pod, container, image, reason, message}) {
  const kind = classifyImagePullMessage(message);
  const detail = message ? `: ${message}` : '';
  let text = `Pod "${pod}" container "${container}" cannot pull image "${image}" from ${registryHost(image)} (${reason})${detail}.`;
  if (kind === 'proxy-tls-network') {
    text += ' This looks like a corporate proxy, a TLS-inspecting firewall or a network block. ' +
      'Check that the cluster nodes trust your proxy CA, that the registry is reachable from the nodes, ' +
      'and see "kubectl describe pod" for the full event.';
  }
  return text;
}

/** Like summarizeContainers in the issue, but keeps the waiting message. */
export function summarizeContainers(statuses) {
  return statuses.map(s => {
    const base = `${s.name}: waiting: ${s.waitingReason}`;
    return s.waitingMessage ? `${base} (${s.waitingMessage})` : base;
  }).join('; ');
}

/** Poll number where the 3rd bad poll in a row lands, or null. */
export function attemptsUntilFatal(messages, threshold = 3) {
  let strikes = 0;
  for (let i = 0; i < messages.length; i++) {
    strikes = isFatalImagePull(messages[i]) ? strikes + 1 : 0;
    if (strikes >= threshold) return i + 1;
  }
  return null;
}
