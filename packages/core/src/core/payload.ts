/**
 * Reimplementación headless de `Je` (encryptPayload) de main.*.chunk.js.
 *
 * Envoltorio PBKDF2-SHA1 (100 it, 192 bytes) + AES-256-CBC
 * donde la "contraseña", la sal y el texto cifrado viajan en el mismo cuerpo.
 *
 * datos[0] = n(6 hex) + a(10 hex) + base64(AES) + i(8 hex) + t(8 hex)
 * datos[1] = p1(6 hex) + base64(s1 + 'false' + s2 sin '==') + p2(6 hex)
 */
import {
  createCipheriv,
  pbkdf2Sync,
  randomBytes,
  randomInt,
} from 'node:crypto';

const hex = (bytes: number) => randomBytes(bytes).toString('hex');

const pick5 = (alphabet: string) =>
  Array.from({ length: 5 }, () => alphabet[randomInt(alphabet.length)]).join(
    '',
  );

const GENERATORS: Record<string, () => string> = {
  '1': () => pick5('02468'),
  '2': () => pick5('13579'),
  '3': () => pick5('abcdefghijklmnopqrstuvwxyz'),
  '4': () => pick5('ABCDEFGHIJKLMNOPQRSTUVWXYZ'),
  '5': () => pick5('~!@#$%^&*()+=-]}{[?/.>,<*-+'),
};

/** 5 dígitos de '12345'; cada dígito d produce generador[d]() + d. */
export const makeIdPeticion = (): string => {
  let out = '';
  for (const d of pick5('12345')) out += GENERATORS[d]!() + d;
  return out;
};

export const encryptPayload = (data: object): { datos: [string, string] } => {
  // El original añade id_peticion al final del objeto antes de serializar
  const json = JSON.stringify({ ...data, id_peticion: makeIdPeticion() });

  const a = hex(5); // "password" de PBKDF2 (string UTF-8)
  const t = hex(4); // "salt" de PBKDF2 (string UTF-8)
  const n = hex(3);
  const i = hex(4);

  const dk = pbkdf2Sync(a, t, 100, 192, 'sha1');
  const cipher = createCipheriv(
    'aes-256-cbc',
    dk.subarray(16, 48),
    dk.subarray(0, 16),
  );
  const l = Buffer.concat([
    cipher.update(json, 'utf8'),
    cipher.final(),
  ]).toString('base64');

  const flag = Buffer.from(hex(2) + 'false' + hex(2), 'utf8')
    .toString('base64')
    .replace('==', '');

  return { datos: [n + a + l + i + t, hex(3) + flag + hex(3)] };
};
