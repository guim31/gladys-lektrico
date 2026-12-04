// -----------------------------------------------------------------------------
// One Gladys device per Lektrico charger or energy meter, and their states.
//
// The device external id is built from the serial number: it does not change
// with the IP address. The feature keys below are FOREVER (Gladys keys the
// history, the scenes and the dashboards on them): add new ones, never rename.
// -----------------------------------------------------------------------------

import {
  DEVICE_FEATURE_CATEGORIES as CAT,
  DEVICE_FEATURE_TYPES as TYPES,
  DEVICE_FEATURE_UNITS as UNITS,
} from '@gladysassistant/integration-sdk';
import {
  DEVICE_KIND,
  MAX_CURRENT,
  MODELS,
  chargerReadings,
  meterReadings,
} from './lektrico/model.js';
import { LIMIT_LABELS, NAMES, errorsLabel, pick as pickTable } from './i18n.js';

/** Feature keys (the suffix of the feature external ids). */
export const FEATURE = {
  CONNECTOR_STATUS: 'connector_status',
  CHARGING_STATE: 'charging_state',
  PLUGGED: 'plugged',
  CHARGE: 'charge',
  POWER: 'power',
  POWER_L1: 'power_l1',
  POWER_L2: 'power_l2',
  POWER_L3: 'power_l3',
  CURRENT_L1: 'current_l1',
  CURRENT_L2: 'current_l2',
  CURRENT_L3: 'current_l3',
  VOLTAGE_L1: 'voltage_l1',
  VOLTAGE_L2: 'voltage_l2',
  VOLTAGE_L3: 'voltage_l3',
  SESSION_ENERGY: 'session_energy',
  TOTAL_ENERGY: 'total_energy',
  DYNAMIC_CURRENT: 'dynamic_current',
  LOCKED: 'locked',
  TEMPERATURE: 'temperature',
  LIMIT_REASON: 'limit_reason',
  ERRORS: 'errors',
  ONLINE: 'online',
};

/** The features a user can command (guarded by `allow_control`). */
export const COMMAND_FEATURES = [FEATURE.CHARGE, FEATURE.DYNAMIC_CURRENT, FEATURE.LOCKED];

// Display bounds (the core never enforces them on writes).
const MAX_CHARGER_POWER_W = { 1: 8000, 3: 23000 };
const MAX_METER_POWER_W = 25000;
const MAX_PHASE_CURRENT_A = 80;
const MAX_VOLTAGE_V = 300;

const PHASES = ['l1', 'l2', 'l3'];

const sensor = (extra) => ({
  read_only: true,
  has_feedback: false,
  keep_history: true,
  ...extra,
});

/** The Gladys device type of the external id, by kind. */
export function deviceIds(gladys, unit) {
  return gladys.externalIds(unit.kind, unit.serial);
}

/** "Lektrico 1P7K 500006". */
export function defaultName(unit) {
  return `Lektrico ${MODELS[unit.model]?.label ?? unit.model} ${unit.serial}`;
}

/** The name the user gave the device in Gladys, else the default one. */
export function displayName(gladys, unit) {
  const id = deviceIds(gladys, unit).device;
  const device = (gladys.devices ?? []).find((d) => d.external_id === id);
  return typeof device?.name === 'string' && device.name.trim() !== ''
    ? device.name
    : defaultName(unit);
}

/**
 * The device of a charger or a meter.
 * @param {object} gladys
 * @param {{ kind: string, model: string, serial: string, host: string, firmware?: string|null }} unit
 * @param {{ language: string, poll_interval: string }} config
 */
export function buildDevice(gladys, unit, config) {
  const ids = deviceIds(gladys, unit);
  const names = pickTable(NAMES, config.language);
  const phases = MODELS[unit.model].phases;
  const feature = (key, definition, nameKey = key) => ({
    name: names[nameKey],
    external_id: ids.feature(key),
    ...definition,
  });
  // A single-phase device names its only current and voltage without "L1".
  const phaseName = (base, phase) => (phases === 1 ? base : `${base}_${phase}`);
  const currents = PHASES.slice(0, phases).map((phase) =>
    feature(
      FEATURE[`CURRENT_${phase.toUpperCase()}`],
      sensor({
        category: CAT.ENERGY_SENSOR,
        type: TYPES.ENERGY_SENSOR.CURRENT,
        unit: UNITS.AMPERE,
        min: 0,
        max: MAX_PHASE_CURRENT_A,
      }),
      phaseName('current', phase),
    ),
  );
  const voltages = PHASES.slice(0, phases).map((phase) =>
    feature(
      FEATURE[`VOLTAGE_${phase.toUpperCase()}`],
      sensor({
        category: CAT.ENERGY_SENSOR,
        type: TYPES.ENERGY_SENSOR.VOLTAGE,
        unit: UNITS.VOLT,
        min: 0,
        max: MAX_VOLTAGE_V,
      }),
      phaseName('voltage', phase),
    ),
  );
  const online = feature(
    FEATURE.ONLINE,
    sensor({ category: CAT.INPUT, type: TYPES.INPUT.BINARY, min: 0, max: 1 }),
  );

  let features;
  if (unit.kind === DEVICE_KIND.METER) {
    // Signed powers (a meter at the grid connection sees the export of solar
    // panels): symmetric bounds.
    const powers =
      phases === 1
        ? []
        : PHASES.map((phase) =>
            feature(
              FEATURE[`POWER_${phase.toUpperCase()}`],
              sensor({
                category: CAT.ENERGY_SENSOR,
                type: TYPES.ENERGY_SENSOR.POWER,
                unit: UNITS.WATT,
                min: -MAX_METER_POWER_W,
                max: MAX_METER_POWER_W,
              }),
            ),
          );
    features = [
      feature(
        FEATURE.POWER,
        sensor({
          category: CAT.ENERGY_SENSOR,
          type: TYPES.ENERGY_SENSOR.POWER,
          unit: UNITS.WATT,
          min: -MAX_METER_POWER_W * phases,
          max: MAX_METER_POWER_W * phases,
        }),
        'meter_power',
      ),
      ...powers,
      ...currents,
      ...voltages,
      online,
    ];
  } else {
    features = [
      feature(
        FEATURE.CONNECTOR_STATUS,
        sensor({
          category: CAT.CHARGING_STATION,
          type: TYPES.CHARGING_STATION.CONNECTOR_STATUS,
          min: 0,
          max: 4,
        }),
      ),
      feature(
        FEATURE.CHARGING_STATE,
        sensor({
          category: CAT.CHARGING_STATION,
          type: TYPES.CHARGING_STATION.CHARGING_STATE,
          min: 0,
          max: 5,
        }),
      ),
      feature(
        FEATURE.PLUGGED,
        sensor({
          category: CAT.ELECTRICAL_VEHICLE_CHARGE,
          type: TYPES.ELECTRICAL_VEHICLE_CHARGE.PLUGGED,
          min: 0,
          max: 1,
        }),
      ),
      feature(FEATURE.CHARGE, {
        category: CAT.ELECTRICAL_VEHICLE_CHARGE,
        type: TYPES.ELECTRICAL_VEHICLE_CHARGE.CHARGE_ON,
        min: 0,
        max: 1,
        read_only: false,
        has_feedback: true,
        keep_history: true,
      }),
      feature(
        FEATURE.POWER,
        sensor({
          category: CAT.ENERGY_SENSOR,
          type: TYPES.ENERGY_SENSOR.POWER,
          unit: UNITS.WATT,
          min: 0,
          max: MAX_CHARGER_POWER_W[phases],
        }),
      ),
      ...currents,
      ...voltages,
      // Not an energy-sensor: Gladys' energy monitoring counts every
      // energy-sensor/energy and /index feature as a meter, and this one
      // restarts at 0 with every session.
      feature(
        FEATURE.SESSION_ENERGY,
        sensor({
          category: CAT.ELECTRICAL_VEHICLE_CHARGE,
          type: TYPES.ELECTRICAL_VEHICLE_CHARGE.LAST_CHARGE_ENERGY_ADDED,
          unit: UNITS.KILOWATT_HOUR,
          min: 0,
          max: 200,
        }),
      ),
      // The charger's meter: Gladys computes the consumption from this index.
      feature(
        FEATURE.TOTAL_ENERGY,
        sensor({
          category: CAT.ENERGY_SENSOR,
          type: TYPES.ENERGY_SENSOR.INDEX,
          unit: UNITS.KILOWATT_HOUR,
          min: 0,
          max: 10000000,
        }),
      ),
      feature(FEATURE.DYNAMIC_CURRENT, {
        category: CAT.ELECTRICAL_VEHICLE_CHARGE,
        type: TYPES.ELECTRICAL_VEHICLE_CHARGE.TARGET_CURRENT,
        unit: UNITS.AMPERE,
        min: 0,
        max: MAX_CURRENT,
        read_only: false,
        has_feedback: true,
        keep_history: true,
      }),
      feature(FEATURE.LOCKED, {
        category: CAT.LOCK,
        type: TYPES.LOCK.BINARY,
        min: 0,
        max: 1,
        read_only: false,
        has_feedback: true,
        keep_history: true,
      }),
      feature(
        FEATURE.TEMPERATURE,
        sensor({
          category: CAT.DEVICE_TEMPERATURE_SENSOR,
          type: TYPES.SENSOR.DECIMAL,
          unit: UNITS.CELSIUS,
          min: -40,
          max: 120,
        }),
      ),
      feature(
        FEATURE.LIMIT_REASON,
        sensor({ category: CAT.TEXT, type: TYPES.TEXT.TEXT, min: 0, max: 0 }),
      ),
      feature(
        FEATURE.ERRORS,
        sensor({ category: CAT.TEXT, type: TYPES.TEXT.TEXT, min: 0, max: 0 }),
      ),
      online,
    ];
  }

  const params = [
    { name: 'SERIAL', value: unit.serial },
    { name: 'HOST', value: unit.host },
    { name: 'MODEL', value: unit.model },
  ];
  return {
    name: defaultName(unit),
    external_id: ids.device,
    model: `Lektrico ${MODELS[unit.model].label}`,
    should_poll: true,
    poll_frequency: Number(config.poll_interval) * 1000,
    params,
    features,
  };
}

/**
 * The states of a device that answered.
 * @param {object} gladys
 * @param {object} unit with `info`, the last raw readings
 * @param {string} language
 * @returns {{ device_feature_external_id: string, state?: number, text?: string }[]}
 */
export function statesFor(gladys, unit, language) {
  const ids = deviceIds(gladys, unit);
  const phases = MODELS[unit.model].phases;
  const states = [];
  const number = (key, value) => {
    if (value !== null && value !== undefined && Number.isFinite(value)) {
      states.push({ device_feature_external_id: ids.feature(key), state: value });
    }
  };
  const text = (key, value) => {
    if (typeof value === 'string' && value !== '') {
      states.push({ device_feature_external_id: ids.feature(key), text: value });
    }
  };
  const perPhase = (prefix, values) =>
    values.forEach((value, i) => number(FEATURE[`${prefix}_${PHASES[i].toUpperCase()}`], value));

  if (unit.kind === DEVICE_KIND.METER) {
    const r = meterReadings(unit.info, phases);
    number(FEATURE.POWER, r.power);
    if (phases === 3) {
      perPhase('POWER', r.powers);
    }
    perPhase('CURRENT', r.currents);
    perPhase('VOLTAGE', r.voltages);
  } else {
    const r = chargerReadings(unit.info, phases);
    number(FEATURE.CONNECTOR_STATUS, r.connector);
    number(FEATURE.CHARGING_STATE, r.charging);
    number(FEATURE.PLUGGED, r.plugged);
    number(FEATURE.CHARGE, r.chargeOn);
    number(FEATURE.POWER, r.power);
    perPhase('CURRENT', r.currents);
    perPhase('VOLTAGE', r.voltages);
    number(FEATURE.SESSION_ENERGY, r.sessionKwh);
    number(FEATURE.TOTAL_ENERGY, r.totalKwh);
    number(FEATURE.DYNAMIC_CURRENT, r.dynamicCurrent);
    number(FEATURE.LOCKED, r.locked);
    number(FEATURE.TEMPERATURE, r.temperature);
    text(FEATURE.LIMIT_REASON, pickTable(LIMIT_LABELS, language)[r.limitReason]);
    text(FEATURE.ERRORS, errorsLabel(language, r.errors));
  }
  number(FEATURE.ONLINE, 1);
  return states;
}

/**
 * The states of a device that stopped answering: offline, and for a charger
 * an unavailable connector. The other values keep their last reading.
 */
export function offlineStates(gladys, unit) {
  const ids = deviceIds(gladys, unit);
  const states = [{ device_feature_external_id: ids.feature(FEATURE.ONLINE), state: 0 }];
  if (unit.kind === DEVICE_KIND.CHARGER) {
    // Unavailable and idle: a scene on "charging" must not stay true while
    // nobody knows. The other values keep their last reading.
    states.push(
      { device_feature_external_id: ids.feature(FEATURE.CONNECTOR_STATUS), state: 3 },
      { device_feature_external_id: ids.feature(FEATURE.CHARGING_STATE), state: 4 },
      { device_feature_external_id: ids.feature(FEATURE.CHARGE), state: 0 },
    );
  }
  return states;
}
