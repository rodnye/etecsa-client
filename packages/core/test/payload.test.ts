import test from 'node:test';
import assert from 'node:assert/strict';
import { createDecipheriv, pbkdf2Sync } from 'node:crypto';
import { encryptPayload } from '../src/core/payload.ts';

test('encryptPayload: round-trip como lo haría el servidor', () => {
  const input = {
    operacion: 'autenticar',
    usuario: 'ñandú',
    contrasenna: 'p@ss"é',
  };
  const { datos } = encryptPayload(input);

  const body = datos[0].slice(6); // quita n
  const a = body.slice(0, 10);
  const t = body.slice(-8);
  const ct = body.slice(10, -16); // quita i(8) y t(8)

  const dk = pbkdf2Sync(a, t, 100, 192, 'sha1');
  const decipher = createDecipheriv(
    'aes-256-cbc',
    dk.subarray(16, 48),
    dk.subarray(0, 16),
  );
  const json = Buffer.concat([
    decipher.update(ct, 'base64'),
    decipher.final(),
  ]).toString('utf8');
  const parsed = JSON.parse(json);

  assert.equal(parsed.operacion, 'autenticar');
  assert.equal(parsed.usuario, 'ñandú');
  assert.equal(parsed.contrasenna, 'p@ss"é');
  assert.match(parsed.id_peticion, /^(.{5}[1-5]){5}$/);

  const flag = Buffer.from(datos[1].slice(6, -6), 'base64').toString('utf8');
  assert.equal(flag.slice(2, -2), 'false');
});
