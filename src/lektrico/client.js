// -----------------------------------------------------------------------------
// Lektrico local JSON-RPC client (HTTP, no authentication), the calls of the
// lektricowifi library that Home Assistant uses:
//
//   GET  http://<host>/rpc/<method>       read: the answer is the result itself
//   POST http://<host>/rpc                write: { src, id, method, params },
//                                         answer { id, src, dst, result }
//
// Identification: `Device_id.Get` ("1p7k_500006", "m2w_81…"), then
// `charger_config.get` or `M2w_config.Get` (serial number, board revision).
// Charger reading: `charger_info.get` + `app_config.get` +
// `dynamic_current.get`, and `active_errors.get` when `has_active_errors`.
// Meter reading: `Meter_info.Get`.
//
// Every failure becomes a LektricoError whose `kind` the rest of the code
// turns into a message in the user's language.
// -----------------------------------------------------------------------------

import { DEVICE_KIND, MODELS, modelOfDeviceId } from './model.js';

export const ERROR_KINDS = {
  UNREACHABLE: 'unreachable',
  NOT_LEKTRICO: 'not_lektrico',
  REJECTED: 'rejected',
  HTTP: 'http',
};

export class LektricoError extends Error {
  /**
   * @param {string} kind one of ERROR_KINDS
   * @param {string} message
   * @param {object} [details]
   */
  constructor(kind, message, details = {}) {
    super(message);
    this.name = 'LektricoError';
    this.kind = kind;
    Object.assign(this, details);
  }
}

/** The JSON-RPC `src` of every command (lektricowifi sends "HASS"). */
export const RPC_SOURCE = 'gladys';

/**
 * @param {object} [options]
 * @param {typeof fetch} [options.fetch]
 * @param {number} [options.timeoutMs] reads; lektricowifi waits 8 s
 * @param {number} [options.commandTimeoutMs] commands: Gladys waits 5 s for a device command
 */
export function createClient({
  fetch: fetchImpl = globalThis.fetch,
  timeoutMs = 8000,
  commandTimeoutMs = 3000,
} = {}) {
  let nextId = 10000000;

  async function request(host, path, init = {}, timeout = timeoutMs) {
    let response;
    try {
      response = await fetchImpl(`http://${host}${path}`, {
        ...init,
        headers: { accept: 'application/json', ...(init.headers ?? {}) },
        signal: AbortSignal.timeout(timeout),
      });
    } catch (err) {
      const reason =
        err?.name === 'TimeoutError' ? 'timeout' : (err?.cause?.code ?? err?.code ?? err?.name);
      throw new LektricoError(ERROR_KINDS.UNREACHABLE, `${host} unreachable (${reason})`, {
        reason,
      });
    }
    const text = await response.text().catch(() => '');
    let body = null;
    try {
      body = text === '' ? null : JSON.parse(text);
    } catch {
      // An HTML page: some other device answers at this address.
    }
    if (response.status !== 200) {
      throw new LektricoError(ERROR_KINDS.HTTP, `${host}${path}: HTTP ${response.status}`, {
        status: response.status,
      });
    }
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      throw new LektricoError(ERROR_KINDS.NOT_LEKTRICO, `${host}${path}: not a JSON-RPC answer`);
    }
    return body;
  }

  const get = (host, method) => request(host, `/rpc/${method}`);

  return {
    get,

    /**
     * What answers at this address.
     * @returns {Promise<{ model: string, kind: string, serial: string, deviceId: string, board: string|null, firmware: string|null }>}
     */
    async identify(host) {
      const { device_id: deviceId } = await get(host, 'Device_id.Get');
      const model = modelOfDeviceId(deviceId);
      if (!model) {
        throw new LektricoError(
          ERROR_KINDS.NOT_LEKTRICO,
          `${host}: unknown device id ${JSON.stringify(deviceId ?? null)}`,
        );
      }
      const kind = MODELS[model].kind;
      const config = await get(
        host,
        kind === DEVICE_KIND.CHARGER ? 'charger_config.get' : 'M2w_config.Get',
      );
      // The serial number, or the digits of the device id as a fallback.
      const serial = String(config.serial_number ?? String(deviceId).split('_').pop() ?? '').trim();
      if (!/^[A-Za-z0-9-]{1,32}$/.test(serial)) {
        throw new LektricoError(ERROR_KINDS.NOT_LEKTRICO, `${host}: no serial number`);
      }
      let firmware = null;
      if (kind === DEVICE_KIND.METER) {
        const version = await get(host, 'Sw_version.Get').catch(() => null);
        firmware = typeof version?.fw_version === 'string' ? version.fw_version : null;
      }
      return {
        model,
        kind,
        serial,
        deviceId: String(deviceId),
        board: typeof config.board_revision === 'string' ? config.board_revision : null,
        firmware,
      };
    },

    /** The merged readings of a charger (see src/lektrico/model.js). */
    async readCharger(host) {
      const info = await get(host, 'charger_info.get');
      const appConfig = await get(host, 'app_config.get');
      const data = { ...info, ...appConfig };
      if (data.has_active_errors) {
        Object.assign(data, await get(host, 'active_errors.get'));
      }
      // The current limit Gladys sets lives in dynamic_current.get; an older
      // firmware without it keeps the value of charger_info / app_config.
      try {
        Object.assign(data, await get(host, 'dynamic_current.get'));
      } catch (err) {
        if (!(err instanceof LektricoError) || err.kind === ERROR_KINDS.UNREACHABLE) {
          throw err;
        }
      }
      return data;
    },

    /** The readings of an energy meter. */
    async readMeter(host) {
      return get(host, 'Meter_info.Get');
    },

    /**
     * Send one command. Resolves with the answer once the device accepted it.
     * @param {string} host
     * @param {string} method
     * @param {object} [params]
     */
    async call(host, method, params) {
      nextId = nextId >= 99999999 ? 10000000 : nextId + 1;
      const payload = { src: RPC_SOURCE, id: nextId, method };
      if (params !== undefined) {
        payload.params = params;
      }
      const body = await request(
        host,
        '/rpc',
        {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify(payload),
        },
        Math.min(timeoutMs, commandTimeoutMs),
      );
      // Success is `result: true` (lektricowifi's tests); anything else, refused.
      if (
        (body.error !== undefined && body.error !== null) ||
        body.result === false ||
        !('result' in body)
      ) {
        const reason =
          typeof body.error?.message === 'string' ? body.error.message : JSON.stringify(body.error);
        throw new LektricoError(ERROR_KINDS.REJECTED, `${host} refused ${method} (${reason})`, {
          body,
        });
      }
      return body;
    },
  };
}
