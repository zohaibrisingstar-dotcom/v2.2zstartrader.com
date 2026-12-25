'use strict';
const assert = require('assert');
const crypto = require('crypto');
const push = require('./web-push');

(async () => {
  const vapid = push.generateVapidKeys();
  assert.strictEqual(push.fromB64url(vapid.publicKey).length, 65);

  const endpoint = 'https://fcm.googleapis.com/fcm/send/test-endpoint';
  const token = push.makeVapidToken(endpoint, vapid, 'https://v2zstartrader.com/');
  const parts = token.split('.');
  assert.strictEqual(parts.length, 3);
  const publicBytes = push.fromB64url(vapid.publicKey);
  const publicKey = crypto.createPublicKey({
    key: {
      kty: 'EC', crv: 'P-256',
      x: push.b64url(publicBytes.subarray(1, 33)),
      y: push.b64url(publicBytes.subarray(33, 65))
    },
    format: 'jwk'
  });
  assert(crypto.verify('sha256', Buffer.from(parts[0] + '.' + parts[1]), {
    key: publicKey, dsaEncoding: 'ieee-p1363'
  }, push.fromB64url(parts[2])));
  const claims = JSON.parse(push.fromB64url(parts[1]).toString('utf8'));
  assert.strictEqual(claims.aud, 'https://fcm.googleapis.com');
  assert.strictEqual(claims.sub, 'https://v2zstartrader.com/');

  // Decrypt a generated RFC 8291 aes128gcm record with the simulated browser key.
  const browserKey = crypto.createECDH('prime256v1');
  const browserPublic = browserKey.generateKeys();
  const auth = crypto.randomBytes(16);
  const subscription = {
    endpoint,
    keys: { p256dh: push.b64url(browserPublic), auth: push.b64url(auth) }
  };
  const message = JSON.stringify({ title: 'Z Star Trader', body: 'Admin replied.' });
  const encrypted = push.encryptPayload(subscription, message);
  const salt = encrypted.subarray(0, 16);
  const recordSize = encrypted.readUInt32BE(16);
  const publicLength = encrypted[20];
  const serverPublic = encrypted.subarray(21, 21 + publicLength);
  const ciphertextAndTag = encrypted.subarray(21 + publicLength);
  const shared = browserKey.computeSecret(serverPublic);
  const info = Buffer.concat([Buffer.from('WebPush: info\0'), browserPublic, serverPublic]);
  const ikm = push.hkdfExpand(push.hkdfExtract(auth, shared), info, 32);
  const prk = push.hkdfExtract(salt, ikm);
  const cek = push.hkdfExpand(prk, 'Content-Encoding: aes128gcm\0', 16);
  const nonce = push.hkdfExpand(prk, 'Content-Encoding: nonce\0', 12);
  const decipher = crypto.createDecipheriv('aes-128-gcm', cek, nonce, { authTagLength: 16 });
  decipher.setAuthTag(ciphertextAndTag.subarray(-16));
  const plaintext = Buffer.concat([
    decipher.update(ciphertextAndTag.subarray(0, -16)),
    decipher.final()
  ]);
  assert.strictEqual(plaintext[plaintext.length - 1], 0x02);
  assert.deepStrictEqual(JSON.parse(plaintext.subarray(0, -1).toString('utf8')), JSON.parse(message));
  assert.strictEqual(recordSize, 4096);

  // Mock the push service to verify the actual outbound VAPID/HTTP request headers.
  const originalFetch = global.fetch;
  let captured = null;
  global.fetch = async (url, options) => {
    captured = { url: String(url), options };
    return { ok: true, status: 201 };
  };
  try {
    const sent = await push.sendNotification(subscription, { title: 'Test' }, vapid, 'https://v2zstartrader.com/');
    assert.deepStrictEqual(sent, { ok: true, status: 201 });
    assert.strictEqual(captured.url, endpoint);
    assert(captured.options.headers.Authorization.startsWith('vapid t='));
    assert.strictEqual(captured.options.headers['Content-Encoding'], 'aes128gcm');
    assert.strictEqual(captured.options.headers.TTL, '86400');
    assert(Buffer.isBuffer(captured.options.body));
  } finally {
    global.fetch = originalFetch;
  }

  assert(push.isTrustedPushHost('fcm.googleapis.com'));
  assert(push.isTrustedPushHost('web.push.apple.com'));
  assert(push.isTrustedPushHost('updates.push.services.mozilla.com'));
  assert(!push.isTrustedPushHost('attacker.example'));
  console.log('Web Push VAPID, RFC 8291 encryption/decryption and outbound request tests passed.');
})().catch(error => {
  console.error(error.stack || error);
  process.exitCode = 1;
});
