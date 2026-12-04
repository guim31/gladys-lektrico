// -----------------------------------------------------------------------------
// The pure mapping of src/lektrico/model.js and the client's error kinds.
// -----------------------------------------------------------------------------

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import {
  CHARGING,
  CONNECTOR,
  STATE,
  chargerReadings,
  limitReason,
  modelOfDeviceId,
} from '../src/lektrico/model.js';
import { ERROR_KINDS, LektricoError, createClient } from '../src/lektrico/client.js';

test('device ids: the prefixes lektricowifi knows', () => {
  assert.equal(modelOfDeviceId('1p7k_500006'), '1p7k');
  assert.equal(modelOfDeviceId('3p22k_600011'), '3p22k');
  assert.equal(modelOfDeviceId('m2w_81800000'), 'em');
  assert.equal(modelOfDeviceId('m2w_83800001'), '3em');
  assert.equal(modelOfDeviceId('shelly1'), null);
  assert.equal(modelOfDeviceId(undefined), null);
});

test('every charger state letter maps onto the Gladys enums', () => {
  const cases = {
    A: [STATE.AVAILABLE, CONNECTOR.AVAILABLE, CHARGING.IDLE, 0],
    B: [STATE.CONNECTED, CONNECTOR.OCCUPIED, CHARGING.EV_CONNECTED, 1],
    B_AUTH: [STATE.NEED_AUTH, CONNECTOR.OCCUPIED, CHARGING.EV_CONNECTED, 1],
    B_PAUSE: [STATE.PAUSED, CONNECTOR.OCCUPIED, CHARGING.PAUSED_BY_CHARGER, 1],
    B_SCHEDULER: [STATE.PAUSED_BY_SCHEDULER, CONNECTOR.OCCUPIED, CHARGING.PAUSED_BY_CHARGER, 1],
    C: [STATE.CHARGING, CONNECTOR.OCCUPIED, CHARGING.CHARGING, 1],
    D: [STATE.CHARGING, CONNECTOR.OCCUPIED, CHARGING.CHARGING, 1],
    E: [STATE.ERROR, CONNECTOR.FAULTED, CHARGING.IDLE, null],
    F: [STATE.ERROR, CONNECTOR.FAULTED, CHARGING.IDLE, null],
    OTA: [STATE.UPDATING, CONNECTOR.UNAVAILABLE, CHARGING.IDLE, null],
    LOCKED: [STATE.LOCKED, CONNECTOR.UNAVAILABLE, CHARGING.IDLE, null],
    WEIRD: [STATE.UNKNOWN, null, null, null],
  };
  for (const [letter, [state, connector, charging, plugged]] of Object.entries(cases)) {
    const r = chargerReadings({ extended_charger_state: letter }, 1);
    assert.deepEqual(
      [r.state, r.connector, r.charging, r.plugged],
      [state, connector, charging, plugged],
      letter,
    );
  }
  // B once the session charged: the car stopped by itself.
  const done = chargerReadings({ extended_charger_state: 'B', session_energy: 1200 }, 1);
  assert.equal(done.charging, CHARGING.PAUSED_BY_VEHICLE);
  assert.equal(chargerReadings({ extended_charger_state: 'LOCKED' }, 1).locked, 1);
  assert.equal(chargerReadings({ charger_state: 'A', charger_locked: true }, 1).locked, 1);
});

test('the current limit reason: index, older firmware, out of range', () => {
  assert.equal(limitReason({}), 'no_limit');
  assert.equal(limitReason({ current_limit_reason: 3 }), 'dynamic_limit');
  assert.equal(limitReason({ current_limit_reason: '8' }), 'overtemperature');
  assert.equal(limitReason({ current_limit_reason: 42 }), 'unknown');
  assert.equal(limitReason({ current_limit_reason: 'Installation current' }), 'unknown');
});

async function server(t, handler) {
  const s = createServer(handler);
  await new Promise((resolve) => s.listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise((resolve) => s.close(resolve)));
  return `127.0.0.1:${s.address().port}`;
}

const kindOf = async (promise) => {
  try {
    await promise;
  } catch (err) {
    assert.ok(err instanceof LektricoError, err.message);
    return err.kind;
  }
  return 'resolved';
};

test('client errors: refused, HTML page, unknown device, HTTP error, refused command', async (t) => {
  const client = createClient({ timeoutMs: 1000 });
  assert.equal(await kindOf(client.identify('127.0.0.1:1')), ERROR_KINDS.UNREACHABLE);

  const html = await server(t, (req, res) => res.end('<html>router</html>'));
  assert.equal(await kindOf(client.identify(html)), ERROR_KINDS.NOT_LEKTRICO);

  const other = await server(t, (req, res) => res.end('{"device_id":"shelly_1"}'));
  assert.equal(await kindOf(client.identify(other)), ERROR_KINDS.NOT_LEKTRICO);

  const broken = await server(t, (req, res) => {
    res.statusCode = 500;
    res.end('{}');
  });
  assert.equal(await kindOf(client.readMeter(broken)), ERROR_KINDS.HTTP);

  const refusing = await server(t, (req, res) => res.end('{"id":1,"result":false}'));
  assert.equal(await kindOf(client.call(refusing, 'charge.start')), ERROR_KINDS.REJECTED);
  const failing = await server(t, (req, res) =>
    res.end('{"id":1,"error":{"code":-32601,"message":"Method not found"}}'),
  );
  assert.equal(await kindOf(client.call(failing, 'charge.start')), ERROR_KINDS.REJECTED);
});

test('client: an older firmware without dynamic_current.get keeps the info value', async (t) => {
  const host = await server(t, (req, res) => {
    const answers = {
      '/rpc/charger_info.get': { extended_charger_state: 'A', dynamic_current: 20 },
      '/rpc/app_config.get': { install_current: 16 },
    };
    if (!answers[req.url]) {
      res.statusCode = 404;
    }
    res.end(JSON.stringify(answers[req.url] ?? {}));
  });
  const data = await createClient({ timeoutMs: 1000 }).readCharger(host);
  assert.equal(data.dynamic_current, 20);
});

test('client: a success may carry "error": null; an answer without result is a refusal', async (t) => {
  const client = createClient({ timeoutMs: 1000 });
  const ok = await server(t, (req, res) => res.end('{"id":1,"result":true,"error":null}'));
  assert.equal(await kindOf(client.call(ok, 'charge.stop')), 'resolved');
  const empty = await server(t, (req, res) => res.end('{"id":1}'));
  assert.equal(await kindOf(client.call(empty, 'charge.stop')), ERROR_KINDS.REJECTED);
});

test('older firmware: state_machine_e_activated counts as the state E flag', () => {
  const r = chargerReadings(
    { extended_charger_state: 'E', has_active_errors: true, state_machine_e_activated: true },
    1,
  );
  assert.deepEqual(r.errors, ['state_e_activated']);
});
