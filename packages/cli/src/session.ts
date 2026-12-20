import Conf from 'conf';
import { encrypt, decrypt } from './crypto.ts';
import { CookieJar } from 'tough-cookie';

export interface UserConfig {
  username: string;
  password: string; // Cifrada
  cookies: CookieJar.Serialized | null;
  alias?: string;
}

export interface ConfigSchema {
  activeUser: string | null;
  users: Record<string, UserConfig>;
}

export const store = new Conf<ConfigSchema>({
  projectName: 'etecsa-cli',
  defaults: {
    activeUser: null,
    users: {},
  },
});

const ALIAS_PATTERN = /^[a-zA-Z0-9_-]{1,20}$/;

const onlyDigits = (value: string) => value.replace(/\D/g, '');

/** Texto para mostrar una cuenta: `+53 12345678 (alias)` o solo el usuario. */
export function formatUserLabel(username: string, alias?: string | null) {
  return alias ? `${username} (${alias})` : username;
}

/**
 * Devuelve la clave (username) de la cuenta guardada que corresponde a `input`.
 * (ej: `12345678`, `eduardo`, 53 12345678` y `+53 12345678` apuntan a la misma cuenta).
 */
export function resolveUser(input: string): string | null {
  const query = input.trim();
  if (!query) return null;

  const users = store.get('users');
  if (users[query]) return query;

  const names = Object.keys(users);
  const lower = query.toLowerCase();

  const byAlias = names.find((n) => users[n]?.alias?.toLowerCase() === lower);
  if (byAlias) return byAlias;

  const byName = names.find((n) => n.toLowerCase() === lower);
  if (byName) return byName;

  const digits = onlyDigits(query);
  if (!digits) return null;

  return (
    names.find((n) => {
      if (n.includes('@')) return false;
      const nd = onlyDigits(n);
      return nd !== '' && (nd === digits || nd === '53' + digits);
    }) ?? null
  );
}

/**
 * Valida un alias. Devuelve el mensaje de error, o `null` si es válido.
 * `ownerKey` es la cuenta a la que se le asignaría (para permitir conservar el suyo).
 */
export function validateAlias(alias: string, ownerKey?: string): string | null {
  if (!ALIAS_PATTERN.test(alias)) {
    return 'El alias debe tener de 1 a 20 caracteres: letras, números, "_" o "-" (sin espacios).';
  }
  if (/^\d+$/.test(alias)) {
    return 'El alias no puede estar formado solo por números.';
  }
  const users = store.get('users');
  const lower = alias.toLowerCase();
  const taken = Object.keys(users).find(
    (n) => n !== ownerKey && users[n]?.alias?.toLowerCase() === lower,
  );
  if (taken) {
    return `El alias "${alias}" ya lo usa la cuenta ${taken}.`;
  }
  return null;
}

/** Asigna (o elimina, con `null`) el alias de una cuenta. */
export function setAlias(input: string, alias: string | null) {
  const key = resolveUser(input);
  if (!key) throw new Error(`El usuario ${input} no existe.`);

  const users = store.get('users');
  if (alias === null) {
    delete users[key]!.alias;
  } else {
    const error = validateAlias(alias, key);
    if (error) throw new Error(error);
    users[key]!.alias = alias;
  }
  store.set('users', users);
}

export function saveUser(
  username: string,
  password: string,
  cookies: CookieJar.Serialized,
  alias?: string,
) {
  const users = store.get('users');
  const finalAlias = alias ?? users[username]?.alias;
  users[username] = {
    username,
    password: encrypt(password),
    cookies,
    ...(finalAlias ? { alias: finalAlias } : {}),
  };
  store.set('users', users);
  store.set('activeUser', username);
}

export function updateUserCookies(
  username: string,
  cookies: CookieJar.Serialized,
) {
  const users = store.get('users');
  if (users[username]) {
    users[username].cookies = cookies;
    store.set('users', users);
  }
}

/** Obtiene una cuenta por usuario, alias o teléfono. */
export function getUser(input: string): UserConfig | null {
  const key = resolveUser(input);
  if (!key) return null;
  const user = store.get('users')[key];
  if (!user) return null;

  return {
    ...user,
    password: decrypt(user.password),
  };
}

export function getActiveUser(): UserConfig | null {
  const active = store.get('activeUser');
  if (!active) return null;
  return getUser(active);
}

/** Activa una cuenta (por usuario, alias o teléfono) y devuelve su clave. */
export function setActiveUser(input: string): string {
  const key = resolveUser(input);
  if (!key) {
    throw new Error(`El usuario ${input} no existe.`);
  }
  store.set('activeUser', key);
  return key;
}

export function removeUser(username: string) {
  const users = store.get('users');
  delete users[username];
  store.set('users', users);
  if (store.get('activeUser') === username) {
    store.set('activeUser', null);
  }
}
