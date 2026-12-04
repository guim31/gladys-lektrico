// -----------------------------------------------------------------------------
// Dashboard widget "lektrico" (Gladys 5.2+): one Lektrico device at a glance.
//
// Charger: 3 live tiles (bound to the device features, they follow the states
// without a refresh), 1 status list, and — when "Allow charge commands" is on
// and the widget setting `show_controls` too — 4 buttons: start, stop,
// lock/unlock, current limit. 8 components, the core's budget.
// Meter: live tiles of the power, per phase on a 3EM.
//
// The lock state is marked by its icon, never by the `primary` style,
// invisible in dark mode (Gladys#3153).
// -----------------------------------------------------------------------------

import { WIDGET_COLORS } from '@gladysassistant/integration-sdk';
import { DEVICE_KIND, MAX_CURRENT, MODELS, STATE, chargerReadings } from './lektrico/model.js';
import { FEATURE } from './devices.js';
import {
  ActionFailure,
  LANGS,
  LIMIT_LABELS,
  MESSAGES,
  STATE_LABELS,
  WIDGET_TEXT,
  errorsLabel,
  pick,
} from './i18n.js';
import { WIDGET_KEY } from './hub.js';

export { WIDGET_KEY };

/** Button action keys (forever once published). */
export const WIDGET_ACTION = {
  START: 'start',
  STOP: 'stop',
  LOCK: 'lock',
  UNLOCK: 'unlock',
  SET_CURRENT: 'set_current',
};

const STATE_COLORS = {
  [STATE.AVAILABLE]: WIDGET_COLORS.NEUTRAL,
  [STATE.CONNECTED]: WIDGET_COLORS.INFO,
  [STATE.NEED_AUTH]: WIDGET_COLORS.WARNING,
  [STATE.PAUSED]: WIDGET_COLORS.INFO,
  [STATE.PAUSED_BY_SCHEDULER]: WIDGET_COLORS.INFO,
  [STATE.CHARGING]: WIDGET_COLORS.SUCCESS,
  [STATE.ERROR]: WIDGET_COLORS.DANGER,
  [STATE.UPDATING]: WIDGET_COLORS.WARNING,
  [STATE.LOCKED]: WIDGET_COLORS.WARNING,
  [STATE.UNKNOWN]: WIDGET_COLORS.NEUTRAL,
};

const asBoolean = (value, fallback) =>
  value === undefined || value === null ? fallback : value === true || value === 'true';

/**
 * The content of the widget for one device.
 * @param {object} options
 * @param {object} options.unit the hub's unit (info null when it never answered)
 * @param {string} options.deviceExternalId
 * @param {string} options.language
 * @param {boolean} options.controls show the command buttons
 */
export function buildContent({ unit, deviceExternalId, language, controls }) {
  const text = pick(WIDGET_TEXT, language);
  const featureId = (key) => `${deviceExternalId}:${key}`;
  const phases = MODELS[unit.model]?.phases ?? 1;

  if (unit.kind === DEVICE_KIND.METER) {
    const components = [
      { type: 'value', label: text.power, device_feature: featureId(FEATURE.POWER) },
    ];
    if (phases === 3) {
      for (const phase of ['l1', 'l2', 'l3']) {
        components.push({
          type: 'value',
          label: `${text.power} ${phase.toUpperCase()}`,
          device_feature: featureId(`power_${phase}`),
        });
      }
    }
    if (!unit.online) {
      components.push(offlineStatus(language, text));
    }
    return { ttl_seconds: 60, components };
  }

  const components = [
    { type: 'value', label: text.power, device_feature: featureId(FEATURE.POWER) },
    { type: 'value', label: text.session, device_feature: featureId(FEATURE.SESSION_ENERGY) },
    { type: 'value', label: text.limit, device_feature: featureId(FEATURE.DYNAMIC_CURRENT) },
  ];
  if (!unit.online || !unit.info) {
    components.push(offlineStatus(language, text));
    return { ttl_seconds: 60, components };
  }

  const r = chargerReadings(unit.info, phases);
  const states = pick(STATE_LABELS, language);
  const items = [
    {
      label: text.state,
      value: states[r.state] ?? states.unknown,
      color: STATE_COLORS[r.state] ?? WIDGET_COLORS.NEUTRAL,
    },
    {
      label: text.limitedBy,
      value: pick(LIMIT_LABELS, language)[r.limitReason],
      color: WIDGET_COLORS.NEUTRAL,
    },
  ];
  if (r.errors.length > 0) {
    items.push({
      label: text.errors,
      value: errorsLabel(language, r.errors).slice(0, 40),
      color: WIDGET_COLORS.DANGER,
    });
  }
  components.push({ type: 'status', items });

  if (controls) {
    const button = (label, icon, key) => ({
      type: 'button',
      label,
      icon,
      style: 'secondary',
      action: { key },
    });
    const charging = r.state === STATE.CHARGING;
    components.push(
      button(text.start, charging ? 'check-circle' : 'play', WIDGET_ACTION.START),
      button(text.stop, charging ? 'pause-circle' : 'check-circle', WIDGET_ACTION.STOP),
      r.locked === 1
        ? button(text.unlock, 'lock', WIDGET_ACTION.UNLOCK)
        : button(text.lock, 'unlock', WIDGET_ACTION.LOCK),
      {
        type: 'button',
        label: text.setCurrent,
        icon: 'sliders',
        style: 'secondary',
        action: {
          key: WIDGET_ACTION.SET_CURRENT,
          fields: [
            {
              key: 'amps',
              type: 'number',
              // Form labels must be multi-language objects (core validation).
              label: Object.fromEntries(
                LANGS.map((lang) => [lang, WIDGET_TEXT[lang].currentField]),
              ),
              required: true,
              min: 0,
              max: MAX_CURRENT,
              default: r.dynamicCurrent ?? MAX_CURRENT,
            },
          ],
        },
      },
    );
  }
  return { ttl_seconds: 60, components };
}

function offlineStatus(language, text) {
  return {
    type: 'status',
    items: [
      {
        label: text.state,
        value: pick(STATE_LABELS, language).offline,
        color: WIDGET_COLORS.WARNING,
      },
    ],
  };
}

/** The content when the widget has no device to show. */
export function messageContent(message) {
  return { components: [{ type: 'text', variant: 'body', text: message }] };
}

/**
 * The widget handlers, bound to the hub.
 * @param {import('./hub.js').LektricoHub} hub
 */
export function createWidget(hub) {
  return {
    async get({ settings = {}, language = 'en' }) {
      const text = pick(WIDGET_TEXT, language);
      const deviceExternalId = settings.device;
      if (!deviceExternalId) {
        return messageContent(text.pick);
      }
      const unit = hub.unitOfDevice(deviceExternalId);
      if (!unit) {
        return messageContent(text.unknownDevice);
      }
      const controls =
        Boolean(hub.config?.allow_control) && asBoolean(settings.show_controls, true);
      return buildContent({ unit, deviceExternalId, language, controls });
    },

    async action(actionKey, _params, { settings = {}, values } = {}) {
      const device = settings.device;
      switch (actionKey) {
        case WIDGET_ACTION.START:
          return hub.chargeCommand(device, 'start');
        case WIDGET_ACTION.STOP:
          return hub.chargeCommand(device, 'stop');
        case WIDGET_ACTION.LOCK:
          return hub.setLock(device, true);
        case WIDGET_ACTION.UNLOCK:
          return hub.setLock(device, false);
        case WIDGET_ACTION.SET_CURRENT:
          // A core older than 5.2.0 drops the form and sends no values.
          if (values?.amps === undefined) {
            throw new ActionFailure(MESSAGES.noCurrentReceived);
          }
          return hub.setCurrent(device, values.amps);
        default:
          throw new Error(`Unknown widget action ${actionKey}`);
      }
    },
  };
}

/** For the tests: the ids the content binds to. */
export function boundFeatureIds(content) {
  return content.components.filter((c) => c.device_feature).map((c) => c.device_feature);
}
