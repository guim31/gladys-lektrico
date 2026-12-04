// -----------------------------------------------------------------------------
// Registers every SDK handler on a GladysIntegration (or the SDK's fake
// Gladys) and returns the hub, so index.js stays a few lines and the tests
// drive the very same wiring.
//
// Failures shown to the user are ActionFailure errors: Gladys shows in red
// what a handler throws (its multi-language message), in green what it returns.
// -----------------------------------------------------------------------------

import { createLogger } from '@gladysassistant/integration-sdk';
import { normalizeConfig } from './config.js';
import { LektricoHub, WIDGET_KEY } from './hub.js';
import { MESSAGES } from './i18n.js';
import { SCENE_ACTIONS } from './scenes.js';
import { createWidget } from './widgets.js';

const logger = createLogger({ name: 'app' });

/** Manifest `actions` keys: forever once published. */
export const ACTIONS = ['test_connection'];

/**
 * @param {object} gladys GladysIntegration instance
 * @param {object} [options] test seams: client, timers, now
 */
export function registerHandlers(gladys, options = {}) {
  const hub = new LektricoHub({ gladys, ...options });
  const widget = createWidget(hub);

  // Resolved once the hub has started; the handlers wait for it, so a command
  // arriving during the first read is not lost. Each start owns its promise: a
  // configuration update during the first start waits for its own start.
  let ready = Promise.resolve();
  const whenReady =
    (fn) =>
    async (...args) => {
      await ready;
      return fn(...args);
    };

  async function run(rawConfig) {
    try {
      await hub.start(normalizeConfig(await rawConfig));
    } catch (err) {
      logger.error(`Initialization failed: ${err.message}`);
      await gladys.setConnectionStatus(false, MESSAGES.initFailed).catch(() => {});
    }
  }

  // Starts run one after the other, the latest configuration last.
  let chain = Promise.resolve();
  function start(rawConfig) {
    chain = chain.then(() => run(rawConfig));
    ready = chain;
    return chain;
  }

  gladys.on('connected', async () => {
    // Claim the start before reading the config, so handlers wait for it.
    let release;
    const config = new Promise((resolve) => {
      release = resolve;
    });
    const started = start(config);
    release(gladys.getConfig());
    await started;
  });

  gladys.onConfigUpdated(async (newConfig) => {
    logger.info('Configuration updated');
    await start(newConfig);
  });

  gladys.onScanRequest(
    whenReady(() => hub.cycle({ force: true }).then(() => hub.publishDevices())),
  );

  gladys.onSetValue(
    whenReady(async (device, feature, value) => {
      // The hub writes the one info line of the action, once it succeeded.
      logger.debug(`Command ${feature.external_id} = ${value}`);
      await hub.setValue(device, feature, value);
    }),
  );

  // Fallback of the hub's own timer (see src/hub.js).
  gladys.onPoll(whenReady((device) => hub.pollFromCore(device)));
  gladys.onDeviceCreated(whenReady((device) => hub.deviceCreated(device)));
  gladys.onDeviceUpdated(whenReady((device) => hub.deviceCreated(device)));
  gladys.onDeviceDeleted(whenReady(async () => gladys.requestWidgetRefresh(WIDGET_KEY)));

  gladys.onAction(
    'test_connection',
    whenReady(() => hub.testConnection()),
  );

  for (const [key, handler] of Object.entries(SCENE_ACTIONS)) {
    gladys.onSceneAction(
      key,
      whenReady((fields) => handler(hub, fields)),
    );
  }

  gladys.onWidgetGet(
    WIDGET_KEY,
    whenReady((request) => widget.get(request)),
  );
  gladys.onWidgetAction(
    WIDGET_KEY,
    whenReady((actionKey, params, context) => {
      logger.debug(`Widget action ${actionKey}`);
      return widget.action(actionKey, params, context);
    }),
  );

  gladys.on('disconnected', () => {
    logger.debug('Gladys disconnected: refresh paused');
  });

  return hub;
}
