// -----------------------------------------------------------------------------
// Pure mapping: what a Lektrico device says → the values Gladys stores.
//
// Device types (prefix of `Device_id.Get`, as in the lektricowifi library):
//   1p7k_…   1P7K charger, single phase, 7.4 kW
//   3p22k_…  3P22K charger, three phases, 22 kW
//   m2w_81…  EM energy meter (load balancer), single phase
//   m2w_83…  3EM energy meter (load balancer), three phases
//
// Charger state (`extended_charger_state`, IEC 61851 letters plus Lektrico's
// own) → Gladys' OCPP-aligned enums (CHARGING_STATION_* in the core):
//
//   A            no car             AVAILABLE    IDLE                  unplugged
//   B            car, not drawing   OCCUPIED     EV_CONNECTED, or
//                                               PAUSED_BY_VEHICLE once the
//                                               session charged something, or
//                                               PAUSED_BY_CHARGER when the
//                                               charger holds it back
//                                               (heldByCharger)
//   B_AUTH       waits for an RFID  OCCUPIED     EV_CONNECTED          plugged
//                card or the app
//   B_PAUSE      paused (app, Gladys) OCCUPIED   PAUSED_BY_CHARGER     plugged
//   B_SCHEDULER  paused by schedule OCCUPIED     PAUSED_BY_CHARGER     plugged
//   C, D         charging           OCCUPIED     CHARGING              plugged
//   E, F         error / fault      FAULTED      IDLE                  (unknown)
//   OTA          firmware update    UNAVAILABLE  IDLE                  (unknown)
//   LOCKED       locked             UNAVAILABLE  IDLE                  (unknown)
// -----------------------------------------------------------------------------

export const DEVICE_KIND = { CHARGER: 'charger', METER: 'meter' };

export const MODELS = {
  '1p7k': { kind: DEVICE_KIND.CHARGER, label: '1P7K', phases: 1 },
  '3p22k': { kind: DEVICE_KIND.CHARGER, label: '3P22K', phases: 3 },
  em: { kind: DEVICE_KIND.METER, label: 'EM', phases: 1 },
  '3em': { kind: DEVICE_KIND.METER, label: '3EM', phases: 3 },
};

/**
 * The model of a `device_id` (e.g. "1p7k_500006"), or null when unknown.
 * Same prefixes as lektricowifi's `device_config()`.
 */
export function modelOfDeviceId(deviceId) {
  const id = String(deviceId ?? '').toLowerCase();
  if (id.startsWith('1p7k')) {
    return '1p7k';
  }
  if (id.startsWith('3p22k')) {
    return '3p22k';
  }
  if (id.startsWith('m2w_81')) {
    return 'em';
  }
  if (id.startsWith('m2w_83')) {
    return '3em';
  }
  return null;
}

/** Gladys CHARGING_STATION_CONNECTOR_STATUS. */
export const CONNECTOR = { AVAILABLE: 0, OCCUPIED: 1, RESERVED: 2, UNAVAILABLE: 3, FAULTED: 4 };
/** Gladys CHARGING_STATION_CHARGING_STATE. */
export const CHARGING = {
  CHARGING: 0,
  EV_CONNECTED: 1,
  PAUSED_BY_VEHICLE: 2,
  PAUSED_BY_CHARGER: 3,
  IDLE: 4,
};

/** Readable states (as lektricowifi names them), also the keys of STATE_LABELS. */
export const STATE = {
  AVAILABLE: 'available',
  CONNECTED: 'connected',
  NEED_AUTH: 'need_auth',
  PAUSED: 'paused',
  PAUSED_BY_SCHEDULER: 'paused_by_scheduler',
  CHARGING: 'charging',
  ERROR: 'error',
  UPDATING: 'updating_firmware',
  LOCKED: 'locked',
  UNKNOWN: 'unknown',
};

const STATE_OF_LETTER = {
  A: STATE.AVAILABLE,
  B: STATE.CONNECTED,
  B_AUTH: STATE.NEED_AUTH,
  B_PAUSE: STATE.PAUSED,
  B_SCHEDULER: STATE.PAUSED_BY_SCHEDULER,
  C: STATE.CHARGING,
  D: STATE.CHARGING,
  E: STATE.ERROR,
  F: STATE.ERROR,
  OTA: STATE.UPDATING,
  LOCKED: STATE.LOCKED,
};

/** `extended_charger_state` (or the older `charger_state`) → STATE. */
export function chargerState(info) {
  const letter = String(info?.extended_charger_state ?? info?.charger_state ?? '').toUpperCase();
  return STATE_OF_LETTER[letter] ?? STATE.UNKNOWN;
}

const PLUGGED_STATES = new Set([
  STATE.CONNECTED,
  STATE.NEED_AUTH,
  STATE.PAUSED,
  STATE.PAUSED_BY_SCHEDULER,
  STATE.CHARGING,
]);

/** Why the charger limits the current: `current_limit_reason` index (lektricowifi order). */
export const LIMIT_REASONS = [
  'no_limit',
  'installation_current',
  'user_limit',
  'dynamic_limit',
  'schedule',
  'em_offline',
  'em',
  'ocpp',
  'overtemperature',
  'switching_phases',
  'user_limit',
  '1p_charging_disabled',
  'unknown',
];

export function limitReason(info) {
  const raw = info?.current_limit_reason;
  if (raw === undefined || raw === null) {
    // Older firmware: no limit reported.
    return 'no_limit';
  }
  const index = Number(raw);
  if (!Number.isInteger(index) || index < 0) {
    return 'unknown';
  }
  return LIMIT_REASONS[Math.min(index, LIMIT_REASONS.length - 1)];
}

/** The flags of `active_errors.get`, in display order. */
export const ERROR_FLAGS = [
  'state_e_activated',
  'overtemp',
  'critical_temp',
  'overcurrent',
  'meter_fault',
  'undervoltage_error',
  'overvoltage_error',
  'rcd_error',
  'cp_diode_failure',
  'contactor_failure',
];

/** The active error flags of a charger. */
export function activeErrors(info) {
  if (!info?.has_active_errors) {
    return [];
  }
  // Older firmware names the first flag `state_machine_e_activated` (lektricowifi).
  const flags = { state_e_activated: info.state_machine_e_activated, ...info };
  return ERROR_FLAGS.filter((flag) => flags[flag] === true);
}

/**
 * Limit reasons that stop the charge whatever the current. The others (a
 * dynamic limit, the load balancing of a Lektrico meter, OCPP) only lower the
 * current, and hold the charge back only below 6 A.
 */
const BLOCKING_LIMITS = new Set([
  'schedule',
  'em_offline',
  'overtemperature',
  'switching_phases',
  '1p_charging_disabled',
]);

/**
 * In state B (car plugged in, not drawing): did the charger hold the charge
 * back (dynamic current under 6 A, load balancing, schedule…) rather than
 * the car stop by itself (full, or its own limit)?
 */
export function heldByCharger(info) {
  const dynamic = Number(info?.dynamic_current);
  if (Number.isFinite(dynamic) && dynamic < MIN_CHARGING_CURRENT) {
    return true;
  }
  return BLOCKING_LIMITS.has(limitReason(info));
}

/** The highest dynamic current of both chargers (32 A, the hardware limit). */
export const MAX_CURRENT = 32;
/** IEC 61851: below 6 A a car does not charge; 0 pauses the charge. */
export const MIN_CHARGING_CURRENT = 6;

const num = (value) => {
  const n = Number(value);
  return value === null || value === undefined || value === '' || !Number.isFinite(n) ? null : n;
};
const round = (value, digits) => (value === null ? null : Number(value.toFixed(digits)));
const at = (list, index) => (Array.isArray(list) ? num(list[index]) : null);

/**
 * The values of a charger, from its merged `charger_info.get`,
 * `app_config.get`, `dynamic_current.get` and `active_errors.get`.
 * Units: session energy in Wh on the wire, kWh here; total energy already in kWh.
 */
export function chargerReadings(info, phases) {
  const state = chargerState(info);
  let connector;
  let charging;
  if (state === STATE.AVAILABLE) {
    connector = CONNECTOR.AVAILABLE;
    charging = CHARGING.IDLE;
  } else if (state === STATE.CHARGING) {
    connector = CONNECTOR.OCCUPIED;
    charging = CHARGING.CHARGING;
  } else if (state === STATE.CONNECTED) {
    connector = CONNECTOR.OCCUPIED;
    if (heldByCharger(info)) {
      charging = CHARGING.PAUSED_BY_CHARGER;
    } else {
      charging =
        (num(info.session_energy) ?? 0) > 0 ? CHARGING.PAUSED_BY_VEHICLE : CHARGING.EV_CONNECTED;
    }
  } else if (state === STATE.NEED_AUTH) {
    connector = CONNECTOR.OCCUPIED;
    charging = CHARGING.EV_CONNECTED;
  } else if (state === STATE.PAUSED || state === STATE.PAUSED_BY_SCHEDULER) {
    connector = CONNECTOR.OCCUPIED;
    charging = CHARGING.PAUSED_BY_CHARGER;
  } else if (state === STATE.ERROR) {
    connector = CONNECTOR.FAULTED;
    charging = CHARGING.IDLE;
  } else if (state === STATE.UPDATING || state === STATE.LOCKED) {
    connector = CONNECTOR.UNAVAILABLE;
    charging = CHARGING.IDLE;
  } else {
    connector = null;
    charging = null;
  }

  let plugged = null;
  if (state === STATE.AVAILABLE) {
    plugged = 0;
  } else if (PLUGGED_STATES.has(state)) {
    plugged = 1;
  }

  const sessionWh = num(info.session_energy);
  // `charger_locked` (app_config.get) when the firmware gives it, else the
  // LOCKED state, as Home Assistant reads it.
  let locked = null;
  if (info.charger_locked === true || state === STATE.LOCKED) {
    locked = 1;
  } else if (info.charger_locked === false || state !== STATE.UNKNOWN) {
    locked = 0;
  }
  const currents = [0, 1, 2].slice(0, phases).map((i) => round(at(info.currents, i), 2));
  const voltages = [0, 1, 2].slice(0, phases).map((i) => round(at(info.voltages, i), 1));

  return {
    state,
    connector,
    charging,
    plugged,
    chargeOn: state === STATE.CHARGING ? 1 : 0,
    power: round(num(info.instant_power), 0),
    currents,
    voltages,
    sessionKwh: sessionWh === null ? null : round(sessionWh / 1000, 3),
    totalKwh: round(num(info.total_charged_energy), 3),
    dynamicCurrent: num(info.dynamic_current),
    locked,
    temperature: round(num(info.temperature), 1),
    chargingTime: num(info.charging_time),
    limitReason: limitReason(info),
    errors: activeErrors(info),
    firmware: typeof info.fw_version === 'string' ? info.fw_version : null,
  };
}

/** The values of an energy meter, from `Meter_info.Get`. Powers in W (signed). */
export function meterReadings(info, phases) {
  const pick = (list, digits) => [0, 1, 2].slice(0, phases).map((i) => round(at(list, i), digits));
  const powers = pick(info.active_p, 0);
  const total = powers.every((p) => p === null) ? null : powers.reduce((s, p) => s + (p ?? 0), 0);
  return {
    power: total,
    powers,
    currents: pick(info.current, 2),
    voltages: pick(info.voltage, 1),
  };
}
