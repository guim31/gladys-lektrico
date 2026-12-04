// -----------------------------------------------------------------------------
// End to end: fake Lektrico devices (real HTTP servers speaking the local
// JSON-RPC API), the SDK's fake Gladys, and the wiring of index.js. What a
// user sees: devices, states, commands, triggers, offline devices, the logs.
// -----------------------------------------------------------------------------

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CHARGING, CONNECTOR } from '../src/lektrico/model.js';
import { FEATURE } from '../src/devices.js';
import { HEARTBEAT_MS, SCENE_TRIGGER } from '../src/hub.js';
import { captureLogs, createWorld, lastState, waitFor } from './helpers/world.js';

const featureOf = (device, key) => device.features.find((f) => f.external_id.endsWith(`:${key}`));
const ALLOW = { allow_control: true };

test('one device per charger or meter, keyed on the serial, with its model', async (t) => {
  const world = await createWorld({ fixtures: ['charging', 'threePhase', 'em', 'threeEm'] });
  t.after(() => world.stop());
  const [single, three, em, threeEm] = world.fake.discoveredDevices;
  assert.equal(single.name, 'Lektrico 1P7K 500007');
  assert.equal(single.external_id, 'ext:test-integration:charger:500007');
  assert.equal(single.model, 'Lektrico 1P7K');
  assert.deepEqual(
    single.params.find((p) => p.name === 'HOST'),
    { name: 'HOST', value: world.chargers[0].host },
  );
  assert.equal(featureOf(single, FEATURE.CURRENT_L1).name, 'Courant', 'single phase: no L1');
  assert.equal(featureOf(single, FEATURE.CURRENT_L2), undefined);
  assert.equal(featureOf(three, FEATURE.CURRENT_L3).name, 'Courant L3');
  assert.equal(featureOf(single, FEATURE.POWER).name, 'Puissance de charge', 'French by default');
  assert.equal(featureOf(single, FEATURE.DYNAMIC_CURRENT).read_only, false);

  assert.equal(em.external_id, 'ext:test-integration:meter:800000');
  assert.equal(em.name, 'Lektrico EM 800000');
  assert.equal(featureOf(em, FEATURE.POWER_L1), undefined, 'EM: the power is the only one');
  assert.equal(featureOf(em, FEATURE.CHARGE), undefined, 'a meter has nothing to control');
  assert.deepEqual(
    [featureOf(threeEm, FEATURE.POWER_L2).min, featureOf(threeEm, FEATURE.POWER_L2).max],
    [-25000, 25000],
    'signed power: symmetric bounds',
  );
  assert.deepEqual(world.fake.connectionStatus, { connected: true });
});

test('a charger added to Gladys gets all its states at once, and the widget a nudge', async (t) => {
  const world = await createWorld({ fixtures: ['charging'], create: false });
  t.after(() => world.stop());
  assert.equal(world.fake.states.length, 0, 'nothing sent for a device Gladys does not have');
  const refreshesBefore = world.fake.widgetRefreshes.length;
  await world.fake.deviceCreated(world.fake.discoveredDevices[0]);

  const s = (key) => lastState(world, '500007', key);
  assert.equal(s(FEATURE.CONNECTOR_STATUS), CONNECTOR.OCCUPIED);
  assert.equal(s(FEATURE.CHARGING_STATE), CHARGING.CHARGING);
  assert.equal(s(FEATURE.PLUGGED), 1);
  assert.equal(s(FEATURE.CHARGE), 1);
  assert.equal(s(FEATURE.POWER), 7210);
  assert.equal(s(FEATURE.CURRENT_L1), 31.35);
  assert.equal(s(FEATURE.VOLTAGE_L1), 230);
  assert.equal(s(FEATURE.SESSION_ENERGY), 3.45, 'Wh on the wire, kWh in Gladys');
  assert.equal(s(FEATURE.TOTAL_ENERGY), 18, 'already kWh on the wire');
  assert.equal(s(FEATURE.DYNAMIC_CURRENT), 32);
  assert.equal(s(FEATURE.LOCKED), 0);
  assert.equal(s(FEATURE.TEMPERATURE), 39.8);
  assert.equal(s(FEATURE.LIMIT_REASON), 'Aucune limite');
  assert.equal(s(FEATURE.ERRORS), 'Aucune');
  assert.equal(s(FEATURE.ONLINE), 1);
  assert.ok(world.fake.widgetRefreshes.length > refreshesBefore);
});

test('states of the other models: available, three phases, in error, meters', async (t) => {
  const world = await createWorld({
    fixtures: ['available', 'threePhase', 'error', 'em', 'threeEm'],
    config: { language: 'en' },
  });
  t.after(() => world.stop());
  // 1P7K, no car.
  assert.equal(lastState(world, '500006', FEATURE.CONNECTOR_STATUS), CONNECTOR.AVAILABLE);
  assert.equal(lastState(world, '500006', FEATURE.CHARGING_STATE), CHARGING.IDLE);
  assert.equal(lastState(world, '500006', FEATURE.PLUGGED), 0);
  assert.equal(lastState(world, '500006', FEATURE.CHARGE), 0);
  assert.equal(lastState(world, '500006', FEATURE.TOTAL_ENERGY), 1.123);
  assert.equal(lastState(world, '500006', FEATURE.LIMIT_REASON), 'Installation current');
  // 3P22K, charging on three phases, limited by the dynamic current.
  assert.equal(lastState(world, '600011', FEATURE.CURRENT_L2), 15.91);
  assert.equal(lastState(world, '600011', FEATURE.VOLTAGE_L3), 229.9);
  assert.equal(lastState(world, '600011', FEATURE.DYNAMIC_CURRENT), 16);
  assert.equal(lastState(world, '600011', FEATURE.LIMIT_REASON), 'Dynamic limit');
  // 3P22K in error: faulted, the active errors read from active_errors.get.
  assert.equal(lastState(world, '600012', FEATURE.CONNECTOR_STATUS), CONNECTOR.FAULTED);
  assert.equal(lastState(world, '600012', FEATURE.ERRORS), 'Overtemperature, Critical temperature');
  assert.equal(lastState(world, '600012', FEATURE.PLUGGED), undefined, 'unknown in error');
  // Meters: the export of solar panels is a negative power.
  assert.equal(lastState(world, '800000', FEATURE.POWER, 'meter'), -549);
  assert.equal(lastState(world, '800000', FEATURE.VOLTAGE_L1, 'meter'), 230.5);
  assert.equal(lastState(world, '800001', FEATURE.POWER, 'meter'), 1354);
  assert.equal(lastState(world, '800001', FEATURE.POWER_L2, 'meter'), -302);
  assert.equal(lastState(world, '800001', FEATURE.CURRENT_L3, 'meter'), 2.04);
});

test('the states refresh on the integration timer, without any onPoll from Gladys', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: Date.now() });
  const world = await createWorld({ fixtures: ['charging'], timers: true });
  t.after(() => world.stop());
  assert.equal(world.fake.wsMessages.filter((m) => m.type === 'poll').length, 0);

  world.chargers[0].info.instant_power = 3600;
  t.mock.timers.tick(30000);
  await waitFor(() => lastState(world, '500007', FEATURE.POWER) === 3600, 'the new power');

  world.chargers[0].info.instant_power = 0;
  t.mock.timers.tick(30000);
  await waitFor(() => lastState(world, '500007', FEATURE.POWER) === 0, 'the next period');
});

test("the core's onPoll is a fallback: skipped right after the timer, read when stale", async (t) => {
  let clock = 1_000_000;
  const world = await createWorld({ fixtures: ['charging'] });
  t.after(() => world.stop());
  world.hub.now = () => clock;
  await world.hub.cycle({ force: true });
  const device = world.fake.discoveredDevices[0];
  const before = world.chargers[0].requests.length;

  await world.fake.poll(device);
  assert.equal(world.chargers[0].requests.length, before, 'read just now: skipped');

  clock += 28000; // 93 % of the 30 s period
  world.chargers[0].info.temperature = 41;
  await world.fake.poll(device);
  assert.ok(world.chargers[0].requests.length > before);
  assert.equal(lastState(world, '500007', FEATURE.TEMPERATURE), 41);
});

test('only the changes are sent, and a stable value again after the heartbeat', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-10-15T08:00:00Z') });
  const world = await createWorld({ fixtures: ['charging'] });
  t.after(() => world.stop());
  const count = () => world.fake.states.length;

  const afterCreate = count();
  await world.hub.cycle({ force: true });
  assert.equal(count(), afterCreate, 'nothing changed, nothing sent');

  world.chargers[0].info.temperature = 40.2;
  await world.hub.cycle({ force: true });
  assert.equal(count(), afterCreate + 1, 'one change, one state');

  assert.ok(HEARTBEAT_MS <= 12 * 60 * 60 * 1000, 'at least every 12 hours');
  t.mock.timers.tick(HEARTBEAT_MS + 1000);
  await world.hub.cycle({ force: true });
  assert.ok(count() > afterCreate + 10, 'every value sent again after the heartbeat');
});

test('commands are refused while "Allow charge commands" is off (the default)', async (t) => {
  const world = await createWorld({ fixtures: ['charging'] });
  t.after(() => world.stop());
  const device = world.fake.discoveredDevices[0];
  const ack = await world.fake.setValue(device, featureOf(device, FEATURE.CHARGE), 0);
  assert.equal(ack.success, false);
  assert.match(ack.error.fr, /Autoriser les commandes de charge/);
  assert.equal(world.chargers[0].commands.length, 0, 'nothing sent to the charger');
  assert.equal(lastState(world, '500007', FEATURE.CHARGE), 1);
});

test('commands: stop, start, current limit, lock — sent, then read back', async (t) => {
  const world = await createWorld({ fixtures: ['charging'], config: ALLOW });
  t.after(() => world.stop());
  const device = world.fake.discoveredDevices[0];
  const charger = world.chargers[0];
  const set = (key, value) => world.fake.setValue(device, featureOf(device, key), value);

  assert.equal((await set(FEATURE.CHARGE, 0)).success, true);
  assert.deepEqual(
    { method: charger.commands.at(-1).method, src: charger.commands.at(-1).src },
    { method: 'charge.stop', src: 'gladys' },
  );
  assert.equal(lastState(world, '500007', FEATURE.CHARGE), 0, 'read back after the command');
  assert.equal(lastState(world, '500007', FEATURE.CHARGING_STATE), CHARGING.PAUSED_BY_CHARGER);

  assert.equal((await set(FEATURE.CHARGE, 1)).success, true);
  assert.equal(charger.commands.at(-1).method, 'charge.start');
  assert.equal(lastState(world, '500007', FEATURE.CHARGE), 1);

  assert.equal((await set(FEATURE.DYNAMIC_CURRENT, 10)).success, true);
  assert.deepEqual(charger.commands.at(-1).params, { dynamic_current: 10 });
  assert.equal(lastState(world, '500007', FEATURE.DYNAMIC_CURRENT), 10);
  assert.equal((await set(FEATURE.DYNAMIC_CURRENT, 0)).success, true, '0 pauses');

  const tooLow = await set(FEATURE.DYNAMIC_CURRENT, 3);
  assert.equal(tooLow.success, false);
  assert.match(tooLow.error.fr, /0 \(pause\) ou de 6 à 32 A/);

  assert.equal((await set(FEATURE.LOCKED, 1)).success, true);
  assert.deepEqual(charger.commands.at(-1).params, {
    config_key: 'charger_locked',
    config_value: true,
  });
  assert.equal(lastState(world, '500007', FEATURE.LOCKED), 1);

  charger.refuseCommands = true;
  const refused = await set(FEATURE.LOCKED, 0);
  assert.equal(refused.success, false);
  assert.match(refused.error.fr, /a refusé la commande/);
});

test('a meter has nothing to control', async (t) => {
  const world = await createWorld({ fixtures: ['em'], config: ALLOW });
  t.after(() => world.stop());
  const ack = await world.fake.sceneAction('charge_command', {
    charger: world.fake.discoveredDevices[0].external_id,
    command: 'start',
  });
  assert.equal(ack.success, false);
  assert.match(ack.error.fr, /compteur d'énergie/);
});

test('the scene action: start, stop and override the schedule; plain failures', async (t) => {
  const world = await createWorld({ fixtures: ['available'], config: ALLOW });
  t.after(() => world.stop());
  const charger = world.fake.discoveredDevices[0].external_id;
  for (const [command, method] of [
    ['start', 'charge.start'],
    ['stop', 'charge.stop'],
    ['override_schedule', 'Charging_schedule.Override'],
  ]) {
    const ack = await world.fake.sceneAction('charge_command', { charger, command });
    assert.equal(ack.success, true, command);
    assert.equal(world.chargers[0].commands.at(-1).method, method);
  }
  const unknown = await world.fake.sceneAction('charge_command', {
    charger: 'ext:test-integration:charger:999',
    command: 'start',
  });
  assert.equal(unknown.success, false);
  assert.match(unknown.error.fr, /Borne inconnue/);

  await world.chargers[0].powerOff();
  await world.hub.cycle({ force: true });
  const offline = await world.fake.sceneAction('charge_command', { charger, command: 'stop' });
  assert.equal(offline.success, false);
  assert.match(offline.error.fr, /pas de réponse/);
});

test('"car plugged in" and "charge finished" fire on transitions, never at startup', async (t) => {
  const world = await createWorld({ fixtures: ['available', 'charging'] });
  t.after(() => world.stop());
  assert.deepEqual(world.fake.sceneEvents, [], 'nothing at startup');
  const [free, charging] = world.chargers;

  free.setState('B');
  await world.hub.cycle({ force: true });
  assert.deepEqual(world.fake.sceneEvents, [
    {
      key: SCENE_TRIGGER.VEHICLE_PLUGGED,
      data: { device: 'ext:test-integration:charger:500006', charger: 'Lektrico 1P7K 500006' },
    },
  ]);

  // A pause from the app is not a finished charge.
  charging.setState('B_PAUSE');
  await world.hub.cycle({ force: true });
  assert.equal(world.fake.sceneEvents.length, 1);
  charging.setState('C');
  await world.hub.cycle({ force: true });

  // The car stops drawing by itself: B after C.
  charging.setState('B');
  await world.hub.cycle({ force: true });
  assert.deepEqual(world.fake.sceneEvents.at(-1), {
    key: SCENE_TRIGGER.CHARGE_FINISHED,
    data: {
      device: 'ext:test-integration:charger:500007',
      charger: 'Lektrico 1P7K 500007',
      energy_kwh: 3.45,
    },
  });
  assert.equal(lastState(world, '500007', FEATURE.CHARGING_STATE), CHARGING.PAUSED_BY_VEHICLE);
  await world.hub.cycle({ force: true });
  assert.equal(world.fake.sceneEvents.length, 2, 'once');
});

test('a device that stops answering: offline, one warning, one line on its return', async (t) => {
  const world = await createWorld({ fixtures: ['charging'] });
  t.after(() => world.stop());
  const lines = captureLogs(t, 'info');

  await world.chargers[0].powerOff();
  for (let i = 0; i < 3; i += 1) {
    await world.hub.cycle({ force: true });
  }
  assert.equal(lastState(world, '500007', FEATURE.ONLINE), 0);
  assert.equal(lastState(world, '500007', FEATURE.CONNECTOR_STATUS), CONNECTOR.UNAVAILABLE);
  assert.equal(world.fake.connectionStatus.connected, false);
  assert.match(world.fake.connectionStatus.message.fr, /pas de réponse/);
  assert.equal(typeof world.fake.connectionStatus.message.es, 'string', 'a multi-language object');
  assert.equal(lines.filter((l) => l.includes('[WARN]')).length, 1, lines.join('\n'));

  await world.chargers[0].powerOn();
  await world.hub.cycle({ force: true });
  assert.equal(lastState(world, '500007', FEATURE.ONLINE), 1);
  assert.deepEqual(world.fake.connectionStatus, { connected: true });
  assert.equal(lines.filter((l) => l.includes('answers again')).length, 1, lines.join('\n'));
});

test('another web server at the address: "not a Lektrico device"', async (t) => {
  const world = await createWorld({ fixtures: ['available'] });
  t.after(() => world.stop());
  world.chargers[0].notLektrico = true;
  await world.chargers[0].powerOff();
  await world.hub.cycle({ force: true });
  await world.chargers[0].powerOn();
  await world.hub.cycle({ force: true });
  assert.match(world.fake.connectionStatus.message.en, /not a Lektrico charger or meter/);
});

test('a device off at startup is known from its device, and published when it answers', async (t) => {
  const first = await createWorld({ fixtures: ['charging'] });
  const created = first.fake.discoveredDevices[0];
  const charger = first.chargers[0];
  first.hub.stop();
  await first.gladys.disconnect();
  await charger.powerOff();

  const { createFakeGladys } = await import('@gladysassistant/integration-sdk/testing');
  const { registerHandlers } = await import('../src/app.js');
  const gladys = createFakeGladys({ config: { hosts: charger.host }, devices: [created] });
  const hub = registerHandlers(gladys, { timers: false });
  t.after(async () => {
    hub.stop();
    await gladys.disconnect();
    await charger.close();
  });
  await gladys.connect();
  assert.equal(gladys.fake.discoveredDevices.length, 0);
  assert.equal(gladys.fake.lastState(`${created.external_id}:online`), 0);

  await charger.powerOn();
  await hub.cycle({ force: true });
  assert.equal(gladys.fake.discoveredDevices.length, 1);
  assert.equal(gladys.fake.lastState(`${created.external_id}:online`), 1);
});

test('a normal cycle writes nothing at info', async (t) => {
  const world = await createWorld({ fixtures: ['charging', 'threeEm'] });
  t.after(() => world.stop());
  const info = captureLogs(t, 'info');
  for (let i = 0; i < 3; i += 1) {
    world.chargers[0].info.instant_power = 1000 * i;
    await world.hub.cycle({ force: true });
  }
  await world.fake.poll(world.fake.discoveredDevices[0]);
  assert.deepEqual(info, [], 'a normal cycle is silent at info');
});

test('test_connection: green when every device answers, red with every line otherwise', async (t) => {
  const world = await createWorld({ fixtures: ['charging', 'em'] });
  t.after(() => world.stop());
  const ok = await world.fake.action('test_connection', {});
  assert.equal(ok.success, true);
  assert.match(ok.data.message.fr, /Lektrico 1P7K, n° de série 500007, répond/);
  assert.match(ok.data.message.en, /Lektrico EM, serial 800000, answers/);

  await world.chargers[1].powerOff();
  const failed = await world.fake.action('test_connection', {});
  assert.equal(failed.success, false);
  assert.match(failed.error.fr, /500007, répond/);
  assert.match(failed.error.fr, /pas de réponse/);
});

test('not configured: says what to enter, and starts once the address is given', async (t) => {
  const world = await createWorld({ fixtures: [] });
  t.after(() => world.stop());
  assert.equal(world.fake.connectionStatus.connected, false);
  assert.match(world.fake.connectionStatus.message.fr, /Saisissez l'adresse IP/);
  const ack = await world.fake.action('test_connection', {});
  assert.equal(ack.success, false);

  const { startFakeLektrico, loadFixture, FIXTURES } = await import('./helpers/fakeLektrico.js');
  const device = await startFakeLektrico(loadFixture(FIXTURES.em));
  t.after(() => device.close());
  await world.fake.configUpdated({ hosts: `http://${device.host}/, user@192.0.2.9` });
  assert.equal(world.fake.discoveredDevices.length, 1);
  assert.match(world.fake.connectionStatus.message.en, /Ignored, not an address: \*\*\*/);
});

test('a pause the charger imposes is not a finished charge (current under 6 A, balancing)', async (t) => {
  const world = await createWorld({ fixtures: ['charging'], config: ALLOW });
  t.after(() => world.stop());
  const charger = world.chargers[0];
  // Gladys sets the limit to 0: the car stops drawing (B), held by the charger.
  charger.answers.get('dynamic_current.get').dynamic_current = 0;
  charger.setState('B');
  await world.hub.cycle({ force: true });
  assert.deepEqual(world.fake.sceneEvents, []);
  assert.equal(lastState(world, '500007', FEATURE.CHARGING_STATE), CHARGING.PAUSED_BY_CHARGER);

  // A schedule pause, the same.
  charger.answers.get('dynamic_current.get').dynamic_current = 32;
  charger.setState('C');
  await world.hub.cycle({ force: true });
  charger.info.current_limit_reason = 4;
  charger.setState('B');
  await world.hub.cycle({ force: true });
  assert.deepEqual(world.fake.sceneEvents, []);

  // A dynamic limit of 16 A only lowers the current: the car stopping is a finished charge.
  charger.info.current_limit_reason = 3;
  charger.answers.get('dynamic_current.get').dynamic_current = 16;
  charger.setState('C');
  await world.hub.cycle({ force: true });
  charger.setState('B');
  await world.hub.cycle({ force: true });
  assert.equal(world.fake.sceneEvents.at(-1)?.key, SCENE_TRIGGER.CHARGE_FINISHED);
});

test('one missed answer is forgiven; offline after two, connector unavailable and idle', async (t) => {
  const world = await createWorld({ fixtures: ['charging'] });
  t.after(() => world.stop());
  await world.chargers[0].powerOff();
  await world.hub.cycle({ force: true });
  assert.equal(lastState(world, '500007', FEATURE.ONLINE), 1, 'first miss tolerated');
  assert.deepEqual(world.fake.connectionStatus, { connected: true });
  await world.hub.cycle({ force: true });
  assert.equal(lastState(world, '500007', FEATURE.ONLINE), 0);
  assert.equal(lastState(world, '500007', FEATURE.CHARGING_STATE), CHARGING.IDLE);
  assert.equal(lastState(world, '500007', FEATURE.CHARGE), 0);
});

test('another Lektrico device at a known address is published', async (t) => {
  const world = await createWorld({ fixtures: ['charging'] });
  t.after(() => world.stop());
  const charger = world.chargers[0];
  await charger.powerOff();
  await world.hub.cycle({ force: true });
  await world.hub.cycle({ force: true });
  charger.answers.get('device_id.get').device_id = '1p7k_999111';
  charger.answers.get('charger_config.get').serial_number = 999111;
  await charger.powerOn();
  await world.hub.cycle({ force: true });
  assert.deepEqual(
    world.fake.discoveredDevices.map((d) => d.external_id),
    ['ext:test-integration:charger:999111'],
  );
});

test('a command answered after the read-back budget still succeeds quickly', async (t) => {
  const world = await createWorld({ fixtures: ['charging'], config: ALLOW });
  t.after(() => world.stop());
  const device = world.fake.discoveredDevices[0];
  // The read-back hangs: the command acknowledges anyway.
  t.mock.method(world.hub.client, 'readCharger', () => new Promise(() => {}));
  const started = performance.now();
  const ack = await world.fake.setValue(device, featureOf(device, FEATURE.CHARGE), 0);
  assert.equal(ack.success, true);
  assert.ok(performance.now() - started < 5000, 'within the 5 s the core waits');
});
