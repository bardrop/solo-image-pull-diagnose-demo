import test from 'node:test';
import assert from 'node:assert/strict';
import {
  classifyImagePullMessage, isFatalImagePull, registryHost,
  describeImagePullFailure, summarizeContainers, attemptsUntilFatal,
} from '../image-pull.mjs';

const MSGS = {
  x509: 'Back-off pulling image "ghcr.io/hiero-ledger/hiero-block-node:0.1": failed to do request: Head "https://ghcr.io/v2/x": tls: failed to verify certificate: x509: certificate signed by unknown authority',
  proxy: 'proxyconnect tcp: dial tcp 10.0.0.1:3128: connect: connection refused',
  timeout: 'dial tcp 140.82.112.34:443: i/o timeout',
  dns: 'lookup ghcr.io: no such host',
  auth: 'pull access denied, repository does not exist or may require authorization',
  missing: 'manifest unknown',
};

test('auth and not-found stay fatal as before', () => {
  assert.equal(classifyImagePullMessage(MSGS.auth), 'auth-or-missing');
  assert.equal(classifyImagePullMessage(MSGS.missing), 'auth-or-missing');
});

test('proxy, TLS and network failures are now fatal too', () => {
  for (const k of ['x509', 'proxy', 'timeout', 'dns']) {
    assert.equal(classifyImagePullMessage(MSGS[k]), 'proxy-tls-network', k);
    assert.ok(isFatalImagePull(MSGS[k]), k);
  }
});

test('unknown or empty messages stay recoverable', () => {
  assert.equal(isFatalImagePull('Back-off pulling image'), false);
  assert.equal(isFatalImagePull(undefined), false);
});

test('registry host', () => {
  assert.equal(registryHost('ghcr.io/hiero-ledger/solo:1'), 'ghcr.io');
  assert.equal(registryHost('nginx:1'), 'docker.io');
  assert.equal(registryHost('library/nginx'), 'docker.io');
  assert.equal(registryHost('localhost:5000/a'), 'localhost:5000');
});

test('diagnostic names pod, container, image, host, reason and proxy cause', () => {
  const t = describeImagePullFailure({pod: 'block-node-0', container: 'bn', image: 'ghcr.io/hiero-ledger/hiero-block-node:0.1', reason: 'ImagePullBackOff', message: MSGS.x509});
  for (const s of ['block-node-0', '"bn"', 'hiero-block-node:0.1', 'from ghcr.io', 'ImagePullBackOff', 'x509', 'proxy']) assert.ok(t.includes(s), s);
});

test('auth failure gets no proxy hint', () => {
  const t = describeImagePullFailure({pod: 'p', container: 'c', image: 'a/b:1', reason: 'ErrImagePull', message: MSGS.auth});
  assert.ok(!t.includes('proxy'));
});

test('summary keeps the waiting message', () => {
  const s = summarizeContainers([{name: 'bn', waitingReason: 'ImagePullBackOff', waitingMessage: 'x509: certificate signed by unknown authority'}]);
  assert.equal(s, 'bn: waiting: ImagePullBackOff (x509: certificate signed by unknown authority)');
});

test('fails after 3 strikes, not after 900 polls', () => {
  assert.equal(attemptsUntilFatal(Array(900).fill(MSGS.x509)), 3);
  assert.equal(attemptsUntilFatal(Array(900).fill('Back-off pulling image')), null);
});

test('a good poll resets the streak', () => {
  assert.equal(attemptsUntilFatal([MSGS.dns, MSGS.dns, 'ok', MSGS.dns, MSGS.dns, MSGS.dns]), 6);
});
