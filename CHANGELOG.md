# Changelog

All notable changes to this integration are documented in this file. The format
follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project
uses [semantic versioning](https://semver.org/).

Describe each change under `## [Unreleased]` as you make it. The Release
workflow moves that section under the version it ships, and the section becomes
the notes of the version's GitHub Release.

## [Unreleased]

## [1.0.0] - 2026-12-04

### Added

- Lektrico 1P7K and 3P22K chargers over the local API: connector and charging
  state, car plugged in, charging power, current and voltage per phase, session
  and total energy (an index for Gladys' energy monitoring), current limit,
  lock, temperature, current limit reason, active errors and online state.
- Lektrico EM and 3EM energy meters: power (signed), power per phase, current
  and voltage.
- Charge commands from Gladys (start/stop, current limit, lock), off until
  "Allow charge commands" is turned on.
- Scene triggers "car plugged in" and "charge finished" (with the energy of the
  session), and the scene action "charge command" (start, stop, charge now
  despite the schedule).
- A dashboard widget: state, power, session energy and current limit, with
  start, stop, lock and current buttons.
- A "Test the connection" button, and documentation in English, French, German
  and Spanish.

[Unreleased]: https://github.com/guim31/gladys-lektrico/compare/v1.0.0...HEAD
[1.0.0]: https://github.com/guim31/gladys-lektrico/releases/tag/v1.0.0
