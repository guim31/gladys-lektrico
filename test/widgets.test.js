// -----------------------------------------------------------------------------
// The "lektrico" dashboard widget: valid content within the core's budget,
// bound to features that exist, buttons only when commands are allowed, and
// red failures for the actions.
// -----------------------------------------------------------------------------

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateWidgetContent } from '@gladysassistant/integration-sdk';
import { WIDGET_ACTION, WIDGET_KEY, boundFeatureIds } from '../src/widgets.js';
import { createWorld } from './helpers/world.js';

const LANGS = ['en', 'fr', 'de', 'es'];

async function content(world, device, settings = {}, language = 'fr') {
  const ack = await world.fake.widgetGet(WIDGET_KEY, {
    settings: { device: device.external_id, ...settings },
    language,
  });
  assert.equal(ack.success, true, JSON.stringify(ack));
  return ack.data.content;
}

test('charger and meter content: valid, within budget, bound to real features', async (t) => {
  const world = await createWorld({
    fixtures: ['charging', 'error', 'threeEm', 'em'],
    config: { allow_control: true },
  });
  t.after(() => world.stop());
  for (const device of world.fake.discoveredDevices) {
    for (const language of LANGS) {
      const data = await content(world, device, {}, language);
      assert.deepEqual(validateWidgetContent(data), [], `${device.name} ${language}`);
      assert.ok(data.components.length <= 8);
      assert.ok(data.components.filter((c) => c.type === 'text').length <= 2);
      const ids = new Set(device.features.map((f) => f.external_id));
      for (const id of boundFeatureIds(data)) {
        assert.ok(ids.has(id), `${id} is not a feature of ${device.name}`);
      }
    }
  }
  const [charger] = world.fake.discoveredDevices;
  const buttons = (await content(world, charger)).components.filter((c) => c.type === 'button');
  assert.deepEqual(
    buttons.map((b) => b.action.key),
    [WIDGET_ACTION.START, WIDGET_ACTION.STOP, WIDGET_ACTION.LOCK, WIDGET_ACTION.SET_CURRENT],
  );
  assert.ok(
    buttons.every((b) => b.style === 'secondary'),
    'never primary (dark mode)',
  );
  assert.equal(buttons[0].icon, 'check-circle', 'charging: Start marked by its icon');
});

test('no buttons while commands are off, or when the widget setting hides them', async (t) => {
  const off = await createWorld({ fixtures: ['charging'] });
  t.after(() => off.stop());
  const device = off.fake.discoveredDevices[0];
  assert.equal(
    (await content(off, device)).components.filter((c) => c.type === 'button').length,
    0,
  );

  const on = await createWorld({ fixtures: ['charging'], config: { allow_control: true } });
  t.after(() => on.stop());
  const hidden = await content(on, on.fake.discoveredDevices[0], {
    hide: ['charge_buttons', 'lock_button', 'current_button'],
  });
  assert.equal(hidden.components.filter((c) => c.type === 'button').length, 0);
});

test('widget actions: green on success, red with a message on failure', async (t) => {
  const world = await createWorld({ fixtures: ['charging'], config: { allow_control: true } });
  t.after(() => world.stop());
  const settings = { device: world.fake.discoveredDevices[0].external_id };
  const act = (key, values) => world.fake.widgetAction(WIDGET_KEY, key, {}, { settings, values });

  const stop = await act(WIDGET_ACTION.STOP);
  assert.equal(stop.success, true);
  assert.equal(world.chargers[0].commands.at(-1).method, 'charge.stop');

  const current = await act(WIDGET_ACTION.SET_CURRENT, { amps: 16 });
  assert.equal(current.success, true);
  assert.deepEqual(world.chargers[0].commands.at(-1).params, { dynamic_current: 16 });

  const missing = await act(WIDGET_ACTION.SET_CURRENT);
  assert.equal(missing.success, false);
  assert.match(missing.error.fr, /Gladys 5\.2\.0/);

  world.chargers[0].refuseCommands = true;
  const refused = await act(WIDGET_ACTION.LOCK);
  assert.equal(refused.success, false);
  assert.match(refused.error.es, /ha rechazado la orden/);
});

test('without a device, or an unknown one, the widget says what to do', async (t) => {
  const world = await createWorld({ fixtures: ['em'] });
  t.after(() => world.stop());
  const empty = await world.fake.widgetGet(WIDGET_KEY, { settings: {}, language: 'de' });
  assert.match(empty.data.content.components[0].text, /Wähle/);
  const unknown = await world.fake.widgetGet(WIDGET_KEY, {
    settings: { device: 'ext:test-integration:charger:1' },
    language: 'en',
  });
  assert.match(unknown.data.content.components[0].text, /no longer configured/);
});
