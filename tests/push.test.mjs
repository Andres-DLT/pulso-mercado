import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { validSubscription } from '../lib/push.js';

const sub = (endpoint) => ({ endpoint, keys: { p256dh: 'BPk', auth: 'aGk' } });

describe('suscripciones push', () => {
  it('acepta los servicios push de los navegadores', () => {
    for (const url of [
      'https://fcm.googleapis.com/fcm/send/abc',
      'https://updates.push.services.mozilla.com/wpush/v2/abc',
      'https://web.push.apple.com/QGx',
      'https://wns2-par02p.notify.windows.com/w/?token=abc',
    ]) assert.equal(validSubscription(sub(url)), true, url);
  });

  it('rechaza URLs que convertirían el servidor en un proxy (SSRF)', () => {
    for (const url of [
      'http://fcm.googleapis.com/fcm/send/abc',
      'https://169.254.169.254/latest/meta-data',
      'https://localhost/x',
      'https://evil.example.com/fcm.googleapis.com',
      'https://fcm.googleapis.com.evil.example/x',
      'https://fcm.googleapis.com:8443/x',
      'no-es-url',
    ]) assert.equal(validSubscription(sub(url)), false, url);
  });

  it('exige las claves de cifrado', () => {
    assert.equal(validSubscription({ endpoint: 'https://fcm.googleapis.com/fcm/send/abc' }), false);
  });
});
