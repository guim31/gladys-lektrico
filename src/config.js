// -----------------------------------------------------------------------------
// Integration configuration.
//
// Filled in by the user in Gladys, from the `config_schema` of
// `gladys-assistant-integration.json`. The defaults below MUST match the
// manifest `default` values (test/manifest.test.js checks it).
// -----------------------------------------------------------------------------

export const LANGUAGES = ['en', 'fr', 'de', 'es'];

/** Refresh intervals offered by the form, in seconds (manifest select values). */
export const POLL_INTERVALS = ['10', '15', '30', '60'];

export const DEFAULT_CONFIG = {
  // IP addresses or host names of the chargers and meters on the local network.
  hosts: '',
  poll_interval: '30',
  // Off by default: a start/stop, a current or a lock command can cut the
  // charge of a car (see docs).
  allow_control: false,
  language: 'fr',
};

// An IPv4 address or a host name, optional port. No scheme, path or
// credentials: the local API takes none.
const HOST_PATTERN = /^[A-Za-z0-9](?:[A-Za-z0-9.-]{0,251}[A-Za-z0-9])?(?::\d{1,5})?$/;

/**
 * Split the "hosts" field. Accepts commas, semicolons, spaces or new lines
 * between entries, and forgives a pasted "http://" or a trailing "/".
 * @param {string} raw
 * @returns {{ hosts: string[], invalid: string[] }}
 */
export function parseHosts(raw) {
  const hosts = [];
  const invalid = [];
  for (const entry of String(raw ?? '').split(/[\s,;]+/)) {
    const host = entry.replace(/^https?:\/\//i, '').replace(/\/+$/, '');
    if (host === '') {
      continue;
    }
    if (!HOST_PATTERN.test(host)) {
      // Never echo an entry carrying credentials back in a message or a log.
      invalid.push(host.includes('@') ? '***' : host);
      continue;
    }
    if (!hosts.includes(host.toLowerCase())) {
      hosts.push(host.toLowerCase());
    }
  }
  return { hosts, invalid };
}

const asBoolean = (value) => value === true || value === 'true' || value === 1 || value === '1';

/**
 * Merge the user config with the defaults and derive what the code uses.
 * @param {Record<string, unknown>} raw config returned by the SDK
 */
export function normalizeConfig(raw = {}) {
  const merged = { ...DEFAULT_CONFIG, ...(raw ?? {}) };
  const { hosts, invalid } = parseHosts(merged.hosts);
  return {
    hosts,
    invalidHosts: invalid,
    poll_interval: POLL_INTERVALS.includes(String(merged.poll_interval))
      ? String(merged.poll_interval)
      : DEFAULT_CONFIG.poll_interval,
    allow_control: asBoolean(merged.allow_control),
    language: LANGUAGES.includes(merged.language) ? merged.language : DEFAULT_CONFIG.language,
  };
}

/** The refresh interval, in milliseconds. */
export function pollIntervalMs(config) {
  return Number(config.poll_interval) * 1000;
}

export function isConfigured(config) {
  return config.hosts.length > 0;
}
