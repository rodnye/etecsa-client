import { CookieJar } from 'tough-cookie';
import { DEFAULT_USER_AGENT, SERVER_API } from './consts.ts';
import { encryptPayload } from './core/payload.ts';
import { createAuthApi } from './api/auth/index.ts';
import { createProfileApi } from './api/profile/index.ts';
import { createMobileApi } from './api/mobile/index.ts';
import { createNomenclatorsApi } from './api/nomenclators/index.ts';
import { createPageApi } from './api/page/index.ts';

export interface EtecsaClientContext {
  href: string;
  cookiesJar: CookieJar;
  encryptPayload: (data: object) => { datos: [string, string] };
  /** Envía una petición HTTP gestionando cookies, CSRF y cabeceras. */
  send: (
    method: string,
    url: string,
    body?: string,
  ) => Promise<{ status: number; data: unknown }>;
  ensureInit: () => Promise<void>;
}

export interface EtecsaClientOptions {
  userAgent?: string;
}

export class EtecsaClient implements EtecsaClientContext {
  readonly href = SERVER_API;
  readonly cookiesJar = new CookieJar();
  readonly encryptPayload = encryptPayload;

  public readonly auth: ReturnType<typeof createAuthApi>;
  public readonly profile: ReturnType<typeof createProfileApi>;
  public readonly mobile: ReturnType<typeof createMobileApi>;
  public readonly nom: ReturnType<typeof createNomenclatorsApi>;
  public readonly page: ReturnType<typeof createPageApi>;

  private readonly userAgent: string;
  private _initPromise: Promise<void> | null = null;

  constructor(options: EtecsaClientOptions = {}) {
    this.userAgent = options.userAgent ?? DEFAULT_USER_AGENT;
    this.auth = createAuthApi(this);
    this.profile = createProfileApi(this);
    this.mobile = createMobileApi(this);
    this.nom = createNomenclatorsApi(this);
    this.page = createPageApi(this);
  }

  /**
   * Prepara la sesión (cookie csrftoken)
   */
  init(): Promise<void> {
    this._initPromise ??= this._doInit().catch((err) => {
      this._initPromise = null; // permite reintentar
      throw err;
    });
    return this._initPromise;
  }

  async ensureInit(): Promise<void> {
    if (!this._initPromise) {
      throw new Error('EtecsaClient not initialized. Call init() first.');
    }
    await this._initPromise;
  }

  async send(
    method: string,
    url: string,
    body?: string,
  ): Promise<{ status: number; data: unknown }> {
    const headers: Record<string, string> = {
      'User-Agent': this.userAgent,
      Accept: 'application/json, text/plain, */*',
      Origin: this.href,
      Referer: this.href + '/',
    };
    if (body !== undefined) headers['Content-Type'] = 'application/json';

    const cookies = await this.cookiesJar.getCookies(url);
    if (cookies.length) {
      headers.Cookie = cookies.map((c) => `${c.key}=${c.value}`).join('; ');
    }
    const csrf = cookies.find((c) => c.key === 'csrftoken');
    if (csrf) headers['X-CSRFToken'] = csrf.value;

    const res = await fetch(url, { method, headers, body, redirect: 'manual' });

    for (const setCookie of res.headers.getSetCookie()) {
      await this.cookiesJar.setCookie(setCookie, url, { ignoreError: true });
    }

    const text = await res.text();
    let data: unknown = null;
    if (text) {
      try {
        data = JSON.parse(text);
      } catch {
        data = text;
      }
    }
    return { status: res.status, data };
  }

  private async _doInit(): Promise<void> {
    await this.send('GET', this.href + '/visitantes/home');

    const hasCsrf = async () =>
      (await this.cookiesJar.getCookies(this.href)).some(
        (c) => c.key === 'csrftoken',
      );

    // La SPA pide los datos de portada al arrancar
    // esto es para evitar posibles baneos por comportamiento extraño,
    // tambien deberia de recuperar la cookie
    if (!(await hasCsrf())) {
      await this.send(
        'POST',
        this.href + '/tienda_admin/datos_pagina_api',
        JSON.stringify(
          this.encryptPayload({ operacion: 'cargar_datos_pagina_principal' }),
        ),
      );
    }
  }
}

export default EtecsaClient;
