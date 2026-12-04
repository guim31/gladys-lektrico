// -----------------------------------------------------------------------------
// The Lektrico devices: where they are, what they last said, the refresh loop
// and the commands.
//
// Refresh. The devices are published with `should_poll: true` and a valid
// `poll_frequency`, but the core cannot be trusted to call onPoll (Gladys
// 5.2.0/5.2.1 skip a device created without `should_poll`, and a device keeps
// the polling fields it was created with, GladysAssistant/Gladys#3198). So the
// hub reads the devices on its own timer, and the core's onPoll is a fallback
// that reads a device only when the timer has not done it for 90 % of a
// period. One read per device and period, whoever asks.
//
// States. Only the changes are sent (publishChangedStates), with a heartbeat
// every 6 hours, and only for the devices the user added to Gladys.
// -----------------------------------------------------------------------------

import { createLogger } from '@gladysassistant/integration-sdk';
import { isConfigured, pollIntervalMs } from './config.js';
import { LektricoError, createClient } from './lektrico/client.js';
import {
  DEVICE_KIND,
  MAX_CURRENT,
  MIN_CHARGING_CURRENT,
  MODELS,
  STATE,
  chargerReadings,
  chargerState,
  heldByCharger,
} from './lektrico/model.js';
import {
  FEATURE,
  buildDevice,
  defaultName,
  deviceIds,
  displayName,
  offlineStates,
  statesFor,
} from './devices.js';
import { ActionFailure, MESSAGES, joinMessages } from './i18n.js';
import { createIssueLog } from './issues.js';

const logger = createLogger({ name: 'lektrico' });

export const HEARTBEAT_MS = 6 * 60 * 60 * 1000;

/** Scene trigger keys (manifest `scene_triggers`): forever once published. */
export const SCENE_TRIGGER = {
  VEHICLE_PLUGGED: 'vehicle_plugged',
  CHARGE_FINISHED: 'charge_finished',
};
export const SCENE_TRIGGER_KEYS = Object.values(SCENE_TRIGGER);

/** Widget key (manifest `widgets`): forever once published. */
export const WIDGET_KEY = 'lektrico';

/** Charge commands (scene action `charge_command` and widget buttons). */
export const CHARGE_COMMANDS = {
  start: 'charge.start',
  stop: 'charge.stop',
  override_schedule: 'Charging_schedule.Override',
};

const PLUGGED = new Set([
  STATE.CONNECTED,
  STATE.NEED_AUTH,
  STATE.PAUSED,
  STATE.PAUSED_BY_SCHEDULER,
  STATE.CHARGING,
]);

/** What the widget shows as text: a change asks it to refresh. */
function widgetFields(unit) {
  const i = unit.info ?? {};
  return JSON.stringify([
    unit.online,
    i.extended_charger_state,
    i.charger_locked,
    i.current_limit_reason,
    i.has_active_errors,
    i.dynamic_current,
  ]);
}

const failureMessage = (err, where) => (MESSAGES.failure[err.kind] ?? MESSAGES.failure.http)(where);

export class LektricoHub {
  /**
   * @param {object} options
   * @param {object} options.gladys GladysIntegration (or the SDK's fake Gladys)
   * @param {object} [options.client] Lektrico client (tests: short timeout)
   * @param {boolean} [options.timers] run the refresh timer (tests may turn it off)
   * @param {() => number} [options.now]
   */
  constructor({ gladys, client = createClient(), timers = true, now = () => Date.now() }) {
    this.gladys = gladys;
    this.client = client;
    this.timers = timers;
    this.now = now;
    this.config = null;
    /** Host → { host, kind, model, serial, info, online } (info null until read). */
    this.units = new Map();
    /** Host → its last failure (LektricoError), cleared when it answers. */
    this.failures = new Map();
    this.inFlight = new Map();
    this.polledAt = new Map();
    /** Host → consecutive failed reads. */
    this.missed = new Map();
    this.issues = createIssueLog(logger);
    this.announced = new Set();
    this.lastConnectionStatus = null;
    this.timer = null;
    this.stopped = false;
  }

  // --- Configuration and discovery -------------------------------------------

  async start(config) {
    this.config = config;
    this.stopped = false;
    this.units.clear();
    this.failures.clear();
    this.polledAt.clear();
    this.missed.clear();
    this.lastConnectionStatus = null;
    this.rememberCreatedDevices();
    if (!isConfigured(config)) {
      logger.info('Not configured yet: waiting for a charger or meter address');
      this.schedule();
      await this.reportConnection();
      return;
    }
    await this.cycle({ force: true, publish: false });
    await this.publishDevices();
    this.schedule();
  }

  /**
   * The devices already added to Gladys know their serial, model and address
   * (device params): a device off at startup still gets its "offline" state.
   */
  rememberCreatedDevices() {
    for (const device of this.gladys.devices ?? []) {
      const params = Object.fromEntries((device.params ?? []).map((p) => [p.name, p.value]));
      const model = MODELS[params.MODEL];
      if (!params.SERIAL || !params.HOST || !model) {
        continue;
      }
      const host = String(params.HOST).toLowerCase();
      if (!this.config.hosts.includes(host)) {
        continue;
      }
      this.units.set(host, {
        host,
        kind: model.kind,
        model: params.MODEL,
        serial: String(params.SERIAL),
        info: null,
        online: false,
      });
    }
  }

  /** The devices that answered at least once. */
  answered() {
    // In the order of the configuration, whatever answered first.
    return this.config.hosts
      .map((host) => this.units.get(host))
      .filter((unit) => unit && unit.info !== null);
  }

  async publishDevices() {
    const devices = this.answered().map((unit) => buildDevice(this.gladys, unit, this.config));
    await this.gladys.publishDiscoveredDevices(devices);
  }

  createdDeviceIds() {
    return new Set((this.gladys.devices ?? []).map((device) => device.external_id));
  }

  isCreated(unit) {
    return this.createdDeviceIds().has(deviceIds(this.gladys, unit).device);
  }

  // --- Refresh ----------------------------------------------------------------

  schedule() {
    clearTimeout(this.timer);
    this.timer = null;
    if (!this.timers || this.stopped) {
      return;
    }
    this.timer = setTimeout(async () => {
      this.timer = null;
      try {
        await this.cycle();
      } catch (err) {
        logger.error(`Refresh cycle failed (${err.message})`);
      } finally {
        this.schedule();
      }
    }, pollIntervalMs(this.config));
    this.timer.unref?.();
  }

  stop() {
    this.stopped = true;
    clearTimeout(this.timer);
    this.timer = null;
  }

  /**
   * One refresh of every device. Errors are logged, never thrown.
   * @param {object} [options]
   * @param {boolean} [options.force] read even a device read less than half a period ago
   * @param {boolean} [options.publish] publish the devices when one appears
   */
  async cycle({ force = false, publish = true } = {}) {
    if (this.gladys.connected === false) {
      logger.debug('Gladys unreachable: refresh skipped');
      return;
    }
    const idOf = (unit) => deviceIds(this.gladys, unit).device;
    const knownBefore = new Set(this.answered().map(idOf));
    await Promise.all(this.config.hosts.map((host) => this.pollHost(host, { force })));
    await this.reportConnection();
    // A device seen for the first time (off at startup, or another device at
    // a known address): publish it.
    const appeared = this.answered().some((unit) => !knownBefore.has(idOf(unit)));
    if (appeared && publish) {
      await this.publishDevices().catch((err) =>
        logger.error(`Publishing the devices failed: ${err.message}`),
      );
    }
  }

  /** Read one host, unless it was read less than `minGap` periods ago. */
  async pollHost(host, { force = false, minGap = 0.5 } = {}) {
    let running = this.inFlight.get(host);
    while (running && force) {
      await running;
      running = this.inFlight.get(host);
    }
    if (running) {
      return running;
    }
    const last = this.polledAt.get(host);
    if (!force && last !== undefined && this.now() - last < pollIntervalMs(this.config) * minGap) {
      logger.debug(`${host}: read ${this.now() - last} ms ago, skipped`);
      return undefined;
    }
    this.polledAt.set(host, this.now());
    const run = this.readHost(host).finally(() => this.inFlight.delete(host));
    this.inFlight.set(host, run);
    return run;
  }

  async readHost(host) {
    let unit = this.units.get(host);
    let info;
    try {
      // Identify again after a failure: the address may now be another device.
      if (!unit || unit.info === null || !unit.online) {
        const identity = await this.client.identify(host);
        if (!unit || unit.serial !== identity.serial || unit.model !== identity.model) {
          if (unit) {
            logger.warn(`${host}: now ${identity.deviceId}, was ${unit.model}_${unit.serial}`);
            await this.markOffline(host);
          }
          unit = { host, ...identity, info: null, online: false };
        } else {
          unit = { ...unit, firmware: identity.firmware };
        }
      }
      info =
        unit.kind === DEVICE_KIND.CHARGER
          ? await this.client.readCharger(host)
          : await this.client.readMeter(host);
    } catch (err) {
      if (!(err instanceof LektricoError)) {
        throw err;
      }
      // One missed answer from a device that was online is forgiven (a weak
      // Wi-Fi link): it goes offline on the second one in a row.
      const missed = (this.missed.get(host) ?? 0) + 1;
      this.missed.set(host, missed);
      if (unit?.online && missed < 2) {
        logger.debug(`${host}: ${err.message} (first miss, tolerated)`);
        return;
      }
      this.failures.set(host, err);
      this.issues.fail(host, `${host}: ${err.message}`);
      await this.markOffline(host);
      return;
    }

    this.missed.delete(host);
    this.failures.delete(host);
    const previous = this.units.get(host);
    const current = { ...unit, info, online: true };
    this.units.set(host, current);
    if (!this.announced.has(host)) {
      this.announced.add(host);
      const firmware = current.firmware ?? info.fw_version ?? '?';
      logger.info(`${defaultName(current)} (firmware ${firmware}) answers at ${host}`);
    }
    this.issues.ok(host, `${host}: the device answers again`);
    logger.debug(`${host}: ${JSON.stringify(info).slice(0, 300)}`);

    await this.publishStates(current);
    await this.detectEvents(previous, current);
    if (previous && widgetFields(previous) !== widgetFields(current)) {
      // The widget's status rows are texts, not live tiles: nudge it.
      this.gladys.requestWidgetRefresh(WIDGET_KEY);
    }
  }

  async publishStates(unit) {
    if (!this.isCreated(unit)) {
      return;
    }
    const states = statesFor(this.gladys, unit, this.config.language);
    try {
      await this.gladys.publishChangedStates(states, { heartbeat: HEARTBEAT_MS });
    } catch (err) {
      this.issues.fail(`publish:${unit.serial}`, `Publishing the states failed: ${err.message}`);
      return;
    }
    this.issues.ok(`publish:${unit.serial}`, 'Publishing the states works again');
  }

  async markOffline(host) {
    const unit = this.units.get(host);
    if (!unit) {
      return;
    }
    if (unit.online || (unit.info === null && !unit.offlineNoticed)) {
      unit.offlineNoticed = true;
      unit.online = false;
      this.gladys.requestWidgetRefresh(WIDGET_KEY);
    }
    if (!this.isCreated(unit)) {
      return;
    }
    await this.gladys
      .publishChangedStates(offlineStates(this.gladys, unit), { heartbeat: HEARTBEAT_MS })
      .catch((err) => logger.debug(`Publishing the offline state failed: ${err.message}`));
  }

  /**
   * Scene events, from two consecutive readings of a charger that stayed
   * online (never at startup, never on a reconnection):
   *   - vehicle_plugged: no car → a car;
   *   - charge_finished: charging → connected without drawing (B), i.e. the
   *     car stopped by itself (full, or its own limit). A pause from the app,
   *     Gladys or the schedule (B_PAUSE, B_SCHEDULER) is not a finished charge.
   */
  async detectEvents(previous, unit) {
    if (unit.kind !== DEVICE_KIND.CHARGER || !previous?.online || !previous.info) {
      return;
    }
    if (!this.isCreated(unit)) {
      return;
    }
    const before = chargerState(previous.info);
    const after = chargerState(unit.info);
    const ids = deviceIds(this.gladys, unit);
    const name = displayName(this.gladys, unit);
    if (before === STATE.AVAILABLE && PLUGGED.has(after)) {
      logger.info(`${name}: car plugged in`);
      await this.gladys
        .publishSceneEvent(SCENE_TRIGGER.VEHICLE_PLUGGED, { device: ids.device, charger: name })
        .catch((err) => logger.error(`Scene event vehicle_plugged refused: ${err.message}`));
    }
    // The car stopped by itself: not a pause the charger imposed (current
    // limit under 6 A, load balancing, schedule), which also shows as B.
    if (before === STATE.CHARGING && after === STATE.CONNECTED && !heldByCharger(unit.info)) {
      const r = chargerReadings(unit.info, MODELS[unit.model].phases);
      const data = { device: ids.device, charger: name, energy_kwh: r.sessionKwh };
      logger.info(`${name}: charge finished (${r.sessionKwh} kWh)`);
      await this.gladys
        .publishSceneEvent(SCENE_TRIGGER.CHARGE_FINISHED, data)
        .catch((err) => logger.error(`Scene event charge_finished refused: ${err.message}`));
    }
  }

  /** The connection status of the Configuration screen, sent when it changes. */
  async reportConnection() {
    const notes = [];
    if (this.config.invalidHosts.length > 0) {
      notes.push(MESSAGES.invalidHosts(this.config.invalidHosts.join(', ')));
    }
    let connected;
    let messages;
    if (!isConfigured(this.config)) {
      connected = false;
      messages = [MESSAGES.notConfigured, ...notes];
    } else {
      const failures = this.config.hosts
        .map((host) => [host, this.failures.get(host)])
        .filter(([, err]) => err);
      connected = failures.length === 0;
      messages = [...failures.map(([host, err]) => failureMessage(err, host)), ...notes];
    }
    const message = messages.length > 0 ? joinMessages(messages) : undefined;
    const key = JSON.stringify({ connected, message });
    if (key === this.lastConnectionStatus) {
      return;
    }
    this.lastConnectionStatus = key;
    await this.gladys
      .setConnectionStatus(connected, message)
      .catch((err) => logger.debug(`Connection status not sent: ${err.message}`));
  }

  // --- Gladys asking ----------------------------------------------------------

  /** The unit of a Gladys device external id (known, even offline), or null. */
  unitOfDevice(deviceExternalId) {
    for (const unit of this.units.values()) {
      if (deviceIds(this.gladys, unit).device === deviceExternalId) {
        return unit;
      }
    }
    return null;
  }

  /** The core's onPoll (fallback): reads unless the timer just did. */
  async pollFromCore(device) {
    const unit = this.config ? this.unitOfDevice(device.external_id) : null;
    if (!unit) {
      logger.debug(`onPoll ignored for ${device.external_id}`);
      return;
    }
    await this.pollHost(unit.host, { minGap: 0.9 });
    await this.reportConnection();
  }

  /**
   * A device was just added (or updated) in Gladys: the SDK forgot what it had
   * published for it, so everything is sent again now.
   */
  async deviceCreated(device) {
    const unit = this.config ? this.unitOfDevice(device.external_id) : null;
    if (unit) {
      await this.pollHost(unit.host, { force: true });
    }
    this.gladys.requestWidgetRefresh(WIDGET_KEY);
  }

  /** The charger a command is for: control allowed, known, a charger, online. */
  commandTarget(deviceExternalId) {
    if (!this.config?.allow_control) {
      throw new ActionFailure(MESSAGES.controlDisabled);
    }
    const unit = this.unitOfDevice(deviceExternalId);
    if (!unit) {
      throw new ActionFailure(MESSAGES.unknownCharger);
    }
    if (unit.kind !== DEVICE_KIND.CHARGER) {
      throw new ActionFailure(MESSAGES.notACharger);
    }
    if (!unit.online) {
      throw new ActionFailure(MESSAGES.failure.unreachable(displayName(this.gladys, unit)));
    }
    return unit;
  }

  /** Send, then read back so Gladys shows what the charger did. */
  async send(unit, method, params, what) {
    const started = performance.now();
    try {
      await this.client.call(unit.host, method, params);
    } catch (err) {
      if (err instanceof LektricoError) {
        throw new ActionFailure(failureMessage(err, displayName(this.gladys, unit)));
      }
      throw err;
    }
    logger.info(`${displayName(this.gladys, unit)}: ${what}`);
    // Read back so Gladys shows what the charger did, but within the 5 s
    // the core waits for a device command: past 2 s the read goes on alone.
    const readBack = this.pollHost(unit.host, { force: true }).catch((err) =>
      logger.warn(`${unit.host}: read after the command failed (${err.message})`),
    );
    const left = Math.max(0, 4500 - (performance.now() - started));
    await Promise.race([readBack, new Promise((resolve) => this.delay(left, resolve))]);
  }

  /** A timer that never keeps the process alive. */
  delay(ms, callback) {
    const timer = setTimeout(callback, ms);
    timer.unref?.();
  }

  /** @param {'start'|'stop'|'override_schedule'} command */
  async chargeCommand(deviceExternalId, command) {
    const unit = this.commandTarget(deviceExternalId);
    if (!(command in CHARGE_COMMANDS)) {
      throw new ActionFailure(MESSAGES.unknownCommand);
    }
    // charge.start carries a tag, as lektricowifi sends it.
    const params = command === 'start' ? { tag: 'GLADYS' } : undefined;
    await this.send(unit, CHARGE_COMMANDS[command], params, `charge command ${command}`);
    return MESSAGES.done[command];
  }

  async setCurrent(deviceExternalId, value) {
    const unit = this.commandTarget(deviceExternalId);
    const amps = Math.round(Number(value));
    if (
      value === null ||
      value === '' ||
      !Number.isFinite(amps) ||
      amps < 0 ||
      amps > MAX_CURRENT ||
      (amps > 0 && amps < MIN_CHARGING_CURRENT)
    ) {
      throw new ActionFailure(MESSAGES.currentOutOfRange(MIN_CHARGING_CURRENT, MAX_CURRENT));
    }
    await this.send(
      unit,
      'dynamic_current.set',
      { dynamic_current: amps },
      `current limit set to ${amps} A`,
    );
    return MESSAGES.currentSet(amps);
  }

  async setLock(deviceExternalId, locked) {
    const unit = this.commandTarget(deviceExternalId);
    await this.send(
      unit,
      'app_config.set',
      { config_key: 'charger_locked', config_value: Boolean(locked) },
      locked ? 'locked' : 'unlocked',
    );
    return locked ? MESSAGES.done.lock : MESSAGES.done.unlock;
  }

  /** onSetValue: dispatch by feature. */
  async setValue(device, feature, value) {
    const unit = this.unitOfDevice(device.external_id);
    if (!unit) {
      throw new ActionFailure(MESSAGES.unknownCharger);
    }
    const ids = deviceIds(this.gladys, unit);
    switch (feature.external_id) {
      case ids.feature(FEATURE.CHARGE):
        return this.chargeCommand(device.external_id, Number(value) === 1 ? 'start' : 'stop');
      case ids.feature(FEATURE.DYNAMIC_CURRENT):
        return this.setCurrent(device.external_id, value);
      case ids.feature(FEATURE.LOCKED):
        return this.setLock(device.external_id, Number(value) === 1);
      default:
        throw new ActionFailure(MESSAGES.readOnly);
    }
  }

  /** The "Test the connection" action: one line per address. */
  async testConnection() {
    if (!isConfigured(this.config)) {
      throw new ActionFailure(MESSAGES.notConfigured);
    }
    const lines = [];
    let ok = 0;
    for (const host of this.config.hosts) {
      try {
        const identity = await this.client.identify(host);
        const unit = { host, ...identity };
        lines.push(
          MESSAGES.testOk(
            displayName(this.gladys, unit),
            MODELS[identity.model].label,
            identity.serial,
          ),
        );
        ok += 1;
      } catch (err) {
        if (!(err instanceof LektricoError)) {
          throw err;
        }
        lines.push(failureMessage(err, host));
      }
    }
    if (this.config.invalidHosts.length > 0) {
      lines.push(MESSAGES.invalidHosts(this.config.invalidHosts.join(', ')));
    }
    logger.info(`Action test_connection: ${ok}/${this.config.hosts.length} answer`);
    const message = joinMessages(lines);
    if (ok < this.config.hosts.length) {
      // One address failing is a failure: shown in red, every line kept.
      throw new ActionFailure(message);
    }
    return message;
  }
}
