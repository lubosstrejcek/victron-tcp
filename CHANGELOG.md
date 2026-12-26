# Changelog

All notable changes to this project are documented here. The format is based on
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres
to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [1.5.2] - 2026-12-26

### Fixed
- **Device tools find the device when `unitId` is omitted.** The tool defaults
  (grid 30, PV inverter 31, …) often do not match a real GX: on an Ekrano GX the
  VE.Can grid meter (instance 0) answers on unit 100 and a Fronius on unit 20.
  With `unitId` omitted, a device tool now tries its default and, if nothing
  answers there, probes for the device (a full 0–247 sweep takes ~0.4 s on a
  GX) and says which unit ID it used. An explicit `unitId` is used as given.
- **A device that does not answer is an error, not data.** When every register
  failed, tools returned `"Error reading register"` as each value with
  `isError` unset. They now return `isError` with the unit ID tried and a pointer
  to `victron_discover`; when only some registers fail, the text says how many.
  `structuredContent` carries the `unitId` the readings came from.
- **`victron_discover` lists devices on unit 100 besides the system service.**
  Unit 100 (and 0) reach instance 0 of every service, so a VE.Can grid meter was
  never listed. It now probes all services there and leaves out unit 0 duplicates.
- **MQTT errors no longer claim MQTT is on by default.** A refused port 1883 now
  points to MQTT Access in the GX settings or to `transport: "modbus"`, and the
  "Portal ID is required" error says when the server is configured for Modbus.
  README and FAQ no longer say MQTT needs no setup.

### Added
- `.github/workflows/publish.yml`: publishes to npm from a GitHub release (or by hand
  for an existing tag) with npm trusted publishing (OIDC), no npm token. Checks that
  the tag matches `package.json`, builds and runs the tests and smoke test first.
  Setup steps in the README under **Releasing**.

## [1.5.1] - 2026-12-23

### Fixed
- **`victron_system_overview` pairs every value with the right heading again.**
  Over Modbus, `VictronModbusClient.readRegisters` sorted the requested registers
  by address and returned the results in that sorted order, while tools map
  results back to their input by index. `victron_system_overview` requests its
  registers out of address order, so each group heading was shown with another
  group's values (e.g. "Battery" listed PV AC-coupled power, "Grid" the battery
  values), in both the text and `structuredContent.readings[].group`.
  `readRegisters` still reads in address-sorted batches but now returns results
  in the order requested (MQTT already did). A batch that fails part-way no
  longer yields duplicate entries either.
- **`victron_gx_info` shows the host and port it actually used.** It printed the
  raw `host`/`port` arguments, so with the `VICTRON_HOST` /
  `VICTRON_MODBUS_PORT` fallback the Connection section read "undefined". It now
  prints the resolved connection parameters (MQTT port when `transport=mqtt`).
- Regression tests for both in `tests/overview-gxinfo.test.ts` (simulator).

### Changed
- Dependencies refreshed within semver ranges, including `hono` 4.13.28,
  `cross-spawn` 7.1.2, `ws` 8.23.2 and transitive bumps that resolve
  `npm audit` advisories.
- README: Buy Me a Coffee link (`FUNDING.yml`).

## [1.5.0] - 2026-08-14

### Fixed
- **`victron_gx_info` and `victron_read_register` are usable again** (#31, thanks
  [@agaleraib](https://github.com/agaleraib)). Both declare an `outputSchema` but
  returned only text content, so the MCP SDK rejected every call with `-32602`
  ("has an output schema but no structured content was provided") — the two tools
  were completely broken in 1.4.0. They now attach `structuredContent` matching
  their declared schema (`{ readings: [...] }` and `{ address, value, raw }`
  respectively), mirroring `formatResults()` and `victron_list_registers`. Covered
  by a regression test that drives both tools through an in-memory MCP client
  against the simulator.
- **`VICTRON_HOST` and related env vars now work as documented defaults** (#44).
  `host` (and `port`) were required at the tool input-schema level, so calls
  omitting them were rejected by schema validation before the env-var fallback
  in `buildConnectionParams` could run. `host`, `port`, and (for
  `victron_read_register`) `unitId` are now optional, falling back to
  `VICTRON_HOST`, `VICTRON_MODBUS_PORT`, and `VICTRON_UNIT_ID`; explicit tool
  arguments still override env vars. Omitting the host with no env var set now
  returns an actionable error instead of a raw validation failure.
  `victron_evcs_status` intentionally still requires an explicit `host`, since
  it connects to the EVCS directly rather than the GX device that
  `VICTRON_HOST` points at.

### Changed
- **`@modelcontextprotocol/sdk` 1.29.0 → 1.30.0**, plus routine transitive
  dependency updates (all dev-only or indirect) clearing every open `npm audit`
  advisory — the package now audits at zero.

## [1.4.0] - 2026-06-17

### Fixed
- **Modbus uint32 decoding** no longer overflows to a negative number for values
  ≥ 2³¹ (it used a signed 32-bit bit-shift). This also restores detection of the
  `0xFFFFFFFF` "not available" sentinel for uint32 registers, which previously
  surfaced as `-1`.
- **int16 readings of `-1`** are no longer incorrectly reported as "Not available"
  (a bogus sentinel check flagged the legitimate value `-1`).

### Changed
- Regenerated the runtime register database from the official **CCGX Modbus TCP
  register list Rev 3.71** (890 CCGX registers across 33 categories, plus 42 EVCS
  direct-connection registers), adding the `com.victronenergy.platform` category.
  The Excel converter now normalizes Type-column typos and skips `RESERVED`
  placeholder rows (matched in both the dbus-path and description columns).
- **Disconnected-sensor detection** now also covers `uint64` registers
  (`0xFFFFFFFFFFFFFFFF` → "Not available").
- **MQTT reads** now return as soon as Venus OS publishes
  `N/<portalId>/full_publish_completed`, instead of always waiting out the read
  timeout when a device does not expose some of the requested registers.

### Added
- A stdio smoke test (`npm run smoke`) that boots the built server, verifies its
  advertised capabilities, and performs an end-to-end Modbus read against the
  bundled simulator.
- GitHub Actions CI (build → test → smoke) on Node 24.
- `npm run inspect:cli` for ad-hoc MCP Inspector CLI queries.

## [1.3.1]

- Baseline prior to this changelog.
