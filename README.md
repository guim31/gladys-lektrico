# Lektrico for Gladys Assistant

A [Gladys Assistant](https://gladysassistant.com) external integration for
**Lektrico** EV chargers (1P7K, 3P22K) and energy meters (EM, 3EM), over their
**local JSON-RPC API**: no cloud, no account.

> **Developed without the hardware: feedback welcome.** Written from the
> official [`lektricowifi`](https://github.com/Lektrico/lektricowifi) library
> and the Home Assistant `lektrico` integration, and tested against a simulated
> device. Please open an issue with the integration logs if your charger or
> meter behaves differently.

Not affiliated with Lektrico. "Lektrico" is a trademark of its owner.

## What it does

One Gladys device per charger or meter, keyed on its serial number.

Chargers:

- **charging station state** (Gladys `charging-station` features): connector
  (available, occupied, unavailable, faulted) and charging state (charging,
  vehicle connected, paused by the vehicle, paused by the charger, idle), plus
  **car plugged in**;
- **charging power**, **current** and **voltage** (per phase on a 3P22K),
  **session energy**, **total energy** as an index (Gladys' energy monitoring
  computes the consumption and its cost), **temperature**, what **limits the
  current**, **active errors**, **online**;
- **commands**, off until the user turns on "Allow charge commands": start/stop
  the charge, current limit (0 to pause, or 6 to 32 A), lock.

Energy meters: total power, power per phase (3EM), current and voltage, signed
(the export of solar panels is negative).

Plus a **dashboard widget**, two **scene triggers** ("car plugged in", "charge
finished" with the energy of the session), a **charge command scene action**
(start, stop, charge now despite the schedule) and a **Test the connection**
button.

The full user documentation, in four languages, is in [`docs/`](docs/en.md):
[English](docs/en.md), [Français](docs/fr.md), [Deutsch](docs/de.md),
[Español](docs/es.md).

## Requirements

- A Lektrico 1P7K or 3P22K charger, or an EM or 3EM meter, on the local network
  with a fixed IP address (DHCP reservation in the router).
- Gladys **5.2.0** or later (the widget's current button opens a form).

## Installation

In Gladys: **Integrations → Install from GitHub**, enter
`https://github.com/guim31/gladys-lektrico`, then open the Configuration tab,
enter the device addresses and add the devices from the Discovery tab.

## How it works

- Identification once per address: `GET /rpc/Device_id.Get`, then
  `charger_config.get` or `M2w_config.Get` for the serial number.
- Every refresh of a charger reads `charger_info.get`, `app_config.get` and
  `dynamic_current.get` (plus `active_errors.get` when errors are active); a
  meter, `Meter_info.Get`. The integration reads on its own timer (10 s to
  1 min, 30 s by default) and sends Gladys only the values that changed.
- Commands are `POST /rpc` JSON-RPC calls, as `lektricowifi` sends them:
  `charge.start`, `charge.stop`, `Charging_schedule.Override`,
  `dynamic_current.set`, `app_config.set` (`charger_locked`).

## Limits

- No discovery: the Gladys sandbox has no mDNS, enter the addresses.
- Authentication mode, LED brightness, single-phase forcing, load balancing
  mode and firmware updates stay in the Lektrico app.
- No raw capture of a real device was available: the test fixtures are rebuilt
  from the parsing code of `lektricowifi` and the values of its tests and Home
  Assistant's.

## Development

```bash
npm ci
npm run format:check && npm run lint && npm test
npx -y github:GladysAssistant/integration-store --skip-image-check .
```

The tests run the integration against fake Lektrico devices (real HTTP
servers, `test/helpers/fakeLektrico.js`) and the SDK's fake Gladys.

## Credits

- [`lektricowifi`](https://github.com/Lektrico/lektricowifi) by Lektrico (MIT):
  the API calls, the state names and the device types.
- The Home Assistant
  [`lektrico`](https://github.com/home-assistant/core/tree/dev/homeassistant/components/lektrico)
  integration (Apache 2.0): the entities, units and test values.
- Cover: the Lektrico logo and icon, as Lektrico supplied them to the
  [Home Assistant brands](https://github.com/home-assistant/brands/tree/master/core_integrations/lektrico)
  repository.

## License

[Apache-2.0](LICENSE)
