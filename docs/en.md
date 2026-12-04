# Lektrico

Connect your **Lektrico** EV chargers (1P7K, 3P22K) and energy meters (EM, 3EM) to Gladys, over
their local API: no cloud, no account.

> **Developed without the hardware: feedback welcome.** The integration follows the local API as
> the official `lektricowifi` library and the Home Assistant integration use it, and is tested
> against a simulated device. Tell us on the Gladys forum how it behaves with yours.

## What you get

For each charger:

- connector state and charging state (charging, car connected, paused…);
- car plugged in, charging power, current and voltage (per phase on a 3P22K);
- energy of the current session and total energy of the charger (Gladys computes the
  consumption from this index);
- current limit, lock, internal temperature, what limits the current, active errors;
- online or not.

For each energy meter: total power, power per phase (3EM), current and voltage. A meter at the
grid connection sees the export of solar panels as a negative power.

## Requirements

- Gladys 5.2.0 or later.
- A Lektrico charger or energy meter on the same local network as Gladys, with a **fixed IP
  address** (a DHCP reservation in your router).

## Configuration

1. Install the integration: **Integrations → Install from GitHub**, address
   `https://github.com/guim31/gladys-lektrico`.
2. In **Device IP addresses**, enter the address of each charger and meter, separated by
   commas.
3. Choose the **refresh interval** (30 seconds by default). A charger answers four requests per
   reading: do not go below what your network handles comfortably.
4. Turn on **Allow charge commands** only if you want to control the charge from Gladys (see
   below).
5. Choose the **language of the feature names**: names are fixed when a device is added.
6. Open the **Discovery** tab and add your devices.

The **Test the connection** button lists, for each address, the model and serial number that
answer.

## Charge commands

They are **off by default**, because a command, a scene or a voice assistant can stop the charge
of a car you need in the morning. Once **Allow charge commands** is on:

- the **Charge** switch starts (`charge.start`) or stops (`charge.stop`) the charge; starting also
  authorizes a charger waiting for an RFID card;
- the **Current limit** sets the dynamic current, 0 (pause) or 6 to 32 A; it is not saved in the
  charger and may be replaced by the load balancing of a Lektrico meter;
- **Charger locked** locks or unlocks the charger.

While commands are off, these features stay visible but every command is refused with a message.

## Scenes

Triggers:

- **Lektrico: car plugged in**: a car was just plugged in. Variable: the charger name.
- **Lektrico: charge finished**: the car stopped drawing by itself (full, or its own limit). A pause
  from the app, Gladys or the schedule does not count. Variables: energy charged in kWh, charger
  name.

Action **Lektrico charge command**: start or stop the charge, or charge now whatever the schedule
set in the Lektrico app. It needs **Allow charge commands**. The current limit and the lock are
set with the usual "Control a device" action.

## Dashboard

The **Lektrico** widget shows a device chosen in its settings:

- for a charger: power, session energy and current limit (live), state, what limits the current
  and errors, then the **Start**, **Stop**, **Lock/Unlock** and **Current limit** buttons, only
  when commands are allowed; the **Hide** setting can leave them out, one by one, as well as the state block;
- for a meter: the power, and the power per phase on a 3EM.

## Limits

- Developed without the hardware: the answers of the devices come from the library and from
  Home Assistant's tests. Details may differ on your firmware.
- No automatic discovery: Gladys runs in a sandbox without mDNS. Enter the addresses.
- Not covered: authentication mode, LED brightness, single-phase forcing on a 3P22K, load
  balancing mode, firmware update. Use the Lektrico app for those.
- The 1P7K and the EM are single phase: they have one current and one voltage.
- Lektrico does not document any request limit; the integration reads each device once per
  interval.

## Troubleshooting

- **No answer**: check the address, that the device is on the network, and that nothing blocks
  Gladys from reaching it (separate Wi-Fi or VLAN).
- **Not a Lektrico charger or meter**: another device answers at this address.
- **Refused command**: is **Allow charge commands** on? Is the charger online and not updating its
  firmware?
- Detailed logs: set the `LOG_LEVEL` of the integration to `debug`.

## Credits

Based on the work of Lektrico on the `lektricowifi` library (MIT) and the Home Assistant
`lektrico` integration (Apache 2.0). Not affiliated with Lektrico.
