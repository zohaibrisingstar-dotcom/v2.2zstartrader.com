'use strict';
// Minimal RFC 8291 (aes128gcm) + RFC 8292 (VAPID) Web Push sender.
// Uses only Node.js built-in crypto/fetch so no third-party package is required.
const crypto = require('crypto');

function b64url(buffer) {
  return Buffer.from(buffer).toString('base64url');
}

function fromB64url(value) {
  if (typeof value !== 'string' || !/^[A-Za-z0-9_-]+$/.test(value)) {
    throw new Error('Invalid base64url value.');
  }
  return Buffer.from(value, 'base64url');
}

function generateVapidKeys() {
  const pair = crypto.generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
  const jwk = pair.privateKey.export({ format: 'jwk' });
  const publicBytes = Buffer.concat([
    Buffer.from([0x04]),
    fromB64url(jwk.x),
    fromB64url(jwk.y)
  ]);
  return { publicKey: b64url(publicBytes), privateKey: jwk.d };
}

function hkdfExtract(salt, inputKeyMaterial) {
  return crypto.createHmac('sha256', salt).update(inputKeyMaterial).digest();
}

function hkdfExpand(prk, info, length) {
  const infoBuffer = Buffer.isBuffer(info) ? info : Buffer.from(info, 'utf8');
  let previous = Buffer.alloc(0);
  let output = Buffer.alloc(0);
  for (let counter = 1; output.length < length; counter++) {
    if (counter > 255) throw new Error('HKDF output is too long.');
    previous = crypto.createHmac('sha256', prk)
      .update(Buffer.concat([previous, infoBuffer, Buffer.from([counter])]))
      .digest();
    output = Buffer.concat([output, previous]);
  }
  return output.subarray(0, length);
}

function makeVapidToken(endpoint, keys, subject) {
  const endpointUrl = new URL(endpoint);
  const header = b64url(Buffer.from(JSON.stringify({ typ: 'JWT', alg: 'ES256' })));
  const payload = b64url(Buffer.from(JSON.stringify({
    aud: endpointUrl.origin,
    exp: Math.floor(Date.now() / 1000) + 12 * 60 * 60,
    sub: subject
  })));
  const unsigned = header + '.' + payload;
  const publicBytes = fromB64url(keys.publicKey);
  if (publicBytes.length !== 65 || publicBytes[0] !== 0x04) throw new Error('Invalid VAPID public key.');
  const privateJwk = {
    kty: 'EC', crv: 'P-256',
    x: b64url(publicBytes.subarray(1, 33)),
    y: b64url(publicBytes.subarray(33, 65)),
    d: keys.privateKey
  };
  const privateKey = crypto.createPrivateKey({ key: privateJwk, format: 'jwk' });
  const signature = crypto.sign('sha256', Buffer.from(unsigned), {
    key: privateKey,
    dsaEncoding: 'ieee-p1363'
  });
  return unsigned + '.' + b64url(signature);
}

function encryptPayload(subscription, payload) {
  const clientPublic = fromB64url(subscription.keys.p256dh);
  const authSecret = fromB64url(subscription.keys.auth);
  if (clientPublic.length !== 65 || clientPublic[0] !== 0x04 || authSecret.length < 16) {
    throw new Error('Invalid PushSubscription encryption keys.');
  }

  const ecdh = crypto.createECDH('prime256v1');
  const serverPublic = ecdh.generateKeys();
  const sharedSecret = ecdh.computeSecret(clientPublic);

  const keyInfo = Buffer.concat([
    Buffer.from('WebPush: info\0', 'utf8'),
    clientPublic,
    serverPublic
  ]);
  const inputKeyMaterial = hkdfExpand(hkdfExtract(authSecret, sharedSecret), keyInfo, 32);

  const salt = crypto.randomBytes(16);
  const prk = hkdfExtract(salt, inputKeyMaterial);
  const contentKey = hkdfExpand(prk, 'Content-Encoding: aes128gcm\0', 16);
  const nonce = hkdfExpand(prk, 'Content-Encoding: nonce\0', 12);

  const plaintext = Buffer.concat([Buffer.from(payload, 'utf8'), Buffer.from([0x02])]);
  const recordSize = 4096;
  if (plaintext.length + 16 > recordSize) throw new Error('Push notification payload is too large.');

  const cipher = crypto.createCipheriv('aes-128-gcm', contentKey, nonce, { authTagLength: 16 });
  const ciphertext = Buffer.concat([cipher.update(plaintext), cipher.final(), cipher.getAuthTag()]);
  const recordHeader = Buffer.alloc(21);
  salt.copy(recordHeader, 0);
  recordHeader.writeUInt32BE(recordSize, 16);
  recordHeader[20] = serverPublic.length;
  return Buffer.concat([recordHeader, serverPublic, ciphertext]);
}

function isTrustedPushHost(hostname) {
  return hostname === 'fcm.googleapis.com' || hostname.endsWith('.fcm.googleapis.com') ||
    hostname === 'push.services.mozilla.com' || hostname.endsWith('.push.services.mozilla.com') ||
    hostname === 'web.push.apple.com' || hostname.endsWith('.notify.windows.com');
}

async function sendNotification(subscription, payload, keys, subject) {
  const endpoint = new URL(subscription.endpoint);
  if (endpoint.protocol !== 'https:' || endpoint.username || endpoint.password ||
      (endpoint.port && endpoint.port !== '443') || !isTrustedPushHost(endpoint.hostname)) {
    throw new Error('Push endpoint is not a supported public browser push-service URL.');
  }
  const body = encryptPayload(subscription, typeof payload === 'string' ? payload : JSON.stringify(payload));
  const token = makeVapidToken(endpoint.href, keys, subject);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10000);
  if (typeof timer.unref === 'function') timer.unref();
  try {
    const response = await fetch(endpoint.href, {
      method: 'POST',
      redirect: 'error',
      headers: {
        Authorization: 'vapid t=' + token + ', k=' + keys.publicKey,
        'Content-Encoding': 'aes128gcm',
        'Content-Type': 'application/octet-stream',
        TTL: '86400',
        Urgency: 'high'
      },
      body,
      signal: controller.signal
    });
    return { ok: response.ok, status: response.status };
  } finally {
    clearTimeout(timer);
  }
}

module.exports = {
  b64url,
  fromB64url,
  generateVapidKeys,
  hkdfExtract,
  hkdfExpand,
  makeVapidToken,
  encryptPayload,
  isTrustedPushHost,
  sendNotification
};
