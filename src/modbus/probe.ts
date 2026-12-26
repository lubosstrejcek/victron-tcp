import type { RegisterDefinition } from './types.js';
import type { VictronModbusClient } from './client.js';

/**
 * One register per D-Bus service that every device of that service exposes.
 * Reading it at a unit ID tells whether such a device answers there.
 */
export const PROBE_REGISTERS: Record<string, { address: number; words: number }> = {
  'com.victronenergy.system': { address: 800, words: 6 },
  'com.victronenergy.vebus': { address: 3, words: 1 },
  'com.victronenergy.battery': { address: 259, words: 1 },
  'com.victronenergy.solarcharger': { address: 771, words: 1 },
  'com.victronenergy.pvinverter': { address: 1026, words: 1 },
  'com.victronenergy.grid': { address: 2600, words: 1 },
  'com.victronenergy.tank': { address: 3000, words: 1 },
  'com.victronenergy.inverter': { address: 3100, words: 1 },
  'com.victronenergy.genset': { address: 3200, words: 1 },
  'com.victronenergy.temperature': { address: 3300, words: 1 },
  'com.victronenergy.charger': { address: 2307, words: 1 },
  'com.victronenergy.evcharger': { address: 3800, words: 1 },
  'com.victronenergy.acload': { address: 3900, words: 1 },
  'com.victronenergy.alternator': { address: 4100, words: 1 },
  'com.victronenergy.dcload': { address: 4300, words: 1 },
  'com.victronenergy.dcsystem': { address: 4400, words: 1 },
  'com.victronenergy.multi': { address: 4500, words: 1 },
  'com.victronenergy.dcdc': { address: 4800, words: 1 },
  'com.victronenergy.acsystem': { address: 4900, words: 1 },
};

// Common Victron unit IDs: system=100, vebus=227-246, battery=225-226+247,
// solar=226-240, grid=30-31, tank=20-29, temp=24-29, inverter=20-29+239-246.
// Venus OS maps a unit ID to a device instance, and unit IDs 0 and 100 reach
// instance 0 of every service: a grid meter on VE.Can with instance 0 answers
// grid registers on unit 100, not on 30 or 31.
export const COMMON_UNIT_IDS = [100, 0, 247, 246, 245, 244, 239, 238, 227, 226, 225, 30, 31, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29];

// A GX answers a missing unit with a Modbus exception in a few milliseconds
// (a full 0-247 sweep took ~0.4 s on an Ekrano GX), so a full sweep is cheap.
// The budget only matters for a device that times out instead.
const AUTO_DETECT_BUDGET_MS = 15_000;

export function unitIdCandidates(preferred?: number): number[] {
  const seen = new Set<number>();
  const order: number[] = [];
  const add = (id: number): void => {
    if (!seen.has(id)) {
      seen.add(id);
      order.push(id);
    }
  };
  if (preferred !== undefined) add(preferred);
  for (const id of COMMON_UNIT_IDS) add(id);
  for (let id = 0; id <= 247; id++) add(id);
  return order;
}

function probeFor(service: string, registers: RegisterDefinition[]): { address: number; words: number } | undefined {
  const known = PROBE_REGISTERS[service];
  if (known) return known;
  const first = [...registers].sort((a, b) => a.address - b.address)[0];
  return first ? { address: first.address, words: 1 } : undefined;
}

/**
 * Finds the first unit ID where a device of `service` answers, skipping the
 * IDs in `exclude`. Leaves the client set to the unit it found; returns
 * undefined (client unit unchanged in meaning) when none answers.
 */
export async function findUnitId(
  client: VictronModbusClient,
  service: string,
  registers: RegisterDefinition[],
  exclude: number[] = [],
): Promise<number | undefined> {
  const probe = probeFor(service, registers);
  if (!probe) return undefined;

  const deadline = Date.now() + AUTO_DETECT_BUDGET_MS;
  for (const unitId of unitIdCandidates()) {
    if (exclude.includes(unitId)) continue;
    if (Date.now() > deadline) break;
    client.setUnitId(unitId);
    try {
      await client.readRawRegisters(probe.address, probe.words);
      return unitId;
    } catch {
      // No such device at this unit ID.
    }
  }
  return undefined;
}
