// -----------------------------------------------------------------------------
// Scene actions (manifest `scene_actions`, Gladys 5.1+). Keys are forever.
//
// The current limit and the lock need none: they are device features, set by
// the core's own "control a device" action. `charge_command` adds what a
// feature cannot say: "charge now, whatever the schedule" (override), next to
// start and stop.
// -----------------------------------------------------------------------------

import { createLogger } from '@gladysassistant/integration-sdk';

const logger = createLogger({ name: 'scenes' });

export const SCENE_ACTIONS = {
  /**
   * @param {import('./hub.js').LektricoHub} hub
   * @param {{ charger: string, command: 'start'|'stop'|'override_schedule' }} fields
   */
  async charge_command(hub, fields) {
    logger.debug(`Scene action charge_command <- ${fields.command}`);
    await hub.chargeCommand(fields.charger, fields.command);
    return undefined;
  },
};
