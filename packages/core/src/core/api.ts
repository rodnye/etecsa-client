import type { EtecsaClientContext } from '../client.ts';

/**
 * Error lanzado cuando ocurre un fallo en una llamada a la API de ETECSA.
 * Contiene el código de estado HTTP y detalles adicionales si están disponibles.
 */
export class EtecsaApiError extends Error {
  public readonly status: number;
  public readonly details?: unknown;

  constructor(message: string, status: number, details?: unknown) {
    super(message);
    this.name = 'EtecsaApiError';
    this.status = status;
    this.details = details;
  }
}

/**
 * El sitio usa estados 2xx con significado de error:
 * 203 (credenciales inválidas), 204 (no encontrado), 226 (ya existe / límite de intentos).
 */
const SOFT_ERROR_STATUSES = new Set([203, 204, 226]);

const DEFAULT_ERROR_MESSAGE = 'Ocurrió un error al conectar con el servidor';

const extractMessage = (data: unknown): string => {
  if (data && typeof data === 'object') {
    const obj = data as Record<string, unknown>;
    if (typeof obj.mensaje === 'string') return obj.mensaje;
    if (typeof obj.error === 'string') return obj.error;
  }
  return DEFAULT_ERROR_MESSAGE;
};

/**
 * Realiza una petición a la API de ETECSA.
 * En caso de éxito (2xx, salvo 203/204/226) retorna los datos de la respuesta.
 * Si ocurre un error de red o el servidor responde con error, lanza `EtecsaApiError`.
 */
export const requestEtecsaApi = async <T = unknown>(
  context: EtecsaClientContext,
  relative: string,
  config: { method?: string; data?: object } = {},
): Promise<T> => {
  await context.ensureInit();

  let result: { status: number; data: unknown };
  try {
    result = await context.send(
      (config.method || 'get').toUpperCase(),
      context.href + relative,
      config.data
        ? JSON.stringify(context.encryptPayload(config.data))
        : undefined,
    );
  } catch (error) {
    throw new EtecsaApiError(
      error instanceof Error ? error.message : DEFAULT_ERROR_MESSAGE,
      500,
    );
  }

  const { status, data } = result;
  if (status >= 200 && status < 300 && !SOFT_ERROR_STATUSES.has(status)) {
    return data as T;
  }
  throw new EtecsaApiError(extractMessage(data), status, data);
};
