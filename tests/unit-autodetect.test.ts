import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { createServer } from '../src/server.js';
import { createSimulatorServer, type SimulatorServer } from '../scripts/modbus-simulator.js';
import { resetConfigForTesting } from '../src/config.js';
import { buildConnectionParams, formatResults } from '../src/tools/helpers.js';

// Regression tests from a live Ekrano GX (Venus OS 3.87, Modbus TCP):
// - The grid meter sits on VE.Can with device instance 0, so it answers on
//   unit 100 (and 0), not on the tool default 30. victron_grid_status without
//   unitId returned every register as "Error reading register" — as data, not
//   as an error — and victron_discover never listed the meter because it
//   stopped probing unit 100 at the system service.
// - The Fronius PV inverter answers on unit 20, not the default 31.
// - With transport=mqtt but no MQTT on the GX, the errors pointed at MQTT
//   setup only, never back at the configured Modbus transport.

const TEST_PORT = 15505;
const ENV_KEYS = ['VICTRON_TRANSPORT', 'VICTRON_HOST', 'VICTRON_MODBUS_PORT', 'VICTRON_MQTT_PORT', 'VICTRON_PORTAL_ID', 'VICTRON_UNIT_ID'];

let simulator: SimulatorServer;
const originalEnv = { ...process.env };

beforeAll(async () => {
  simulator = await createSimulatorServer(TEST_PORT, {
    unitOverrides: {
      'com.victronenergy.grid': 100,
      'com.victronenergy.pvinverter': 20,
    },
    strictAddresses: true,
  });
});

afterAll(async () => {
  await simulator.stop();
  process.env = { ...originalEnv };
});

beforeEach(() => {
  for (const key of ENV_KEYS) delete process.env[key];
  resetConfigForTesting();
});

async function createTestClient(): Promise<Client> {
  const server = createServer();
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: 'test-client', version: '1.0.0' });
  await Promise.all([client.connect(clientTransport), server.connect(serverTransport)]);
  return client;
}

function textOf(result: { content?: unknown }): string {
  return (result.content as Array<{ type: string; text: string }>).map(c => c.text).join('\n');
}

describe('device tools find the unit ID when it is omitted', () => {
  it('victron_grid_status finds a grid meter on unit 100', async () => {
    const client = await createTestClient();
    const result = await client.callTool({
      name: 'victron_grid_status',
      arguments: { host: '127.0.0.1', port: TEST_PORT },
    });
    expect(result.isError).toBeFalsy();
    const text = textOf(result);
    expect(text).toContain('Unit ID 100 (found automatically; nothing answered on 30)');
    expect(text).toContain('Grid L1 - Power');
    expect(text).not.toContain('Error reading register');
    const structured = result.structuredContent as { unitId: number; readings: Array<{ value: unknown }> };
    expect(structured.unitId).toBe(100);
    expect(structured.readings.some(r => typeof r.value === 'number')).toBe(true);
  });

  it('victron_pvinverter_status finds a PV inverter on unit 20', async () => {
    const client = await createTestClient();
    const result = await client.callTool({
      name: 'victron_pvinverter_status',
      arguments: { host: '127.0.0.1', port: TEST_PORT },
    });
    expect(result.isError).toBeFalsy();
    expect(textOf(result)).toContain('Unit ID 20 (found automatically; nothing answered on 31)');
    expect((result.structuredContent as { unitId: number }).unitId).toBe(20);
  });

  it('an explicit unitId is not second-guessed: no device there is an error', async () => {
    const client = await createTestClient();
    const result = await client.callTool({
      name: 'victron_grid_status',
      arguments: { host: '127.0.0.1', port: TEST_PORT, unitId: 30 },
    });
    expect(result.isError).toBe(true);
    const text = textOf(result);
    expect(text).toContain('none of the');
    expect(text).toContain('unit ID 30');
    expect(text).toContain('victron_discover');
  });

  it('a device that answers on its default unit ID is read there without probing', async () => {
    const client = await createTestClient();
    const result = await client.callTool({
      name: 'victron_battery_status',
      arguments: { host: '127.0.0.1', port: TEST_PORT },
    });
    expect(result.isError).toBeFalsy();
    expect(textOf(result)).not.toContain('found automatically');
    expect((result.structuredContent as { unitId: number }).unitId).toBe(247);
  });
});

describe('victron_discover', () => {
  it('lists instance-0 devices on unit 100 next to the system service', async () => {
    const client = await createTestClient();
    const result = await client.callTool({
      name: 'victron_discover',
      arguments: { host: '127.0.0.1', port: TEST_PORT, startUnitId: 0, endUnitId: 100 },
    });
    expect(result.isError).toBeFalsy();
    const devices = (result.structuredContent as { devices: Array<{ unitId: number; service: string }> }).devices;
    expect(devices).toContainEqual(expect.objectContaining({ unitId: 100, service: 'com.victronenergy.system' }));
    expect(devices).toContainEqual(expect.objectContaining({ unitId: 100, service: 'com.victronenergy.grid' }));
    expect(devices).toContainEqual(expect.objectContaining({ unitId: 20, service: 'com.victronenergy.pvinverter' }));
  });
});

describe('MQTT errors point back at Modbus', () => {
  it('Portal ID error says the server is configured for Modbus', () => {
    process.env['VICTRON_HOST'] = '127.0.0.1';
    resetConfigForTesting();
    expect(() => buildConnectionParams({ transport: 'mqtt' })).toThrow('configured for Modbus TCP');
  });

  it('Portal ID error leaves Modbus out when the server is configured for MQTT', () => {
    process.env['VICTRON_HOST'] = '127.0.0.1';
    process.env['VICTRON_TRANSPORT'] = 'mqtt';
    resetConfigForTesting();
    expect(() => buildConnectionParams({})).toThrow(/^Portal ID is required for MQTT\. Provide portalId, set VICTRON_PORTAL_ID env var, or run victron_mqtt_discover first\.$/);
  });
});

describe('buildConnectionParams with a tool default unit ID', () => {
  it('marks the unit ID for auto-detection when the caller omits it', () => {
    const params = buildConnectionParams({ host: '10.0.0.1', defaultUnitId: 30 });
    expect(params).toMatchObject({ transport: 'modbus', unitId: 30, autoUnitId: true });
  });

  it('keeps an explicit unit ID as is', () => {
    const params = buildConnectionParams({ host: '10.0.0.1', unitId: 31, defaultUnitId: 30 });
    expect(params).toEqual({ transport: 'modbus', host: '10.0.0.1', port: 502, unitId: 31 });
  });
});

describe('formatResults read errors', () => {
  const err = (name: string) => ({ name, description: name, rawValue: 0, value: 'Error reading register', unit: '' });
  const ok = (name: string) => ({ name, description: name, rawValue: 5, value: 5, unit: 'W' });

  it('all registers failing is an error, not data', () => {
    const result = formatResults('Grid Meter Status', [err('a'), err('b')], { unitId: 30, service: 'com.victronenergy.grid' });
    expect(result.isError).toBe(true);
    expect(textOf(result)).toContain('none of the 2 registers could be read on Modbus unit ID 30');
    expect(result.structuredContent).toBeUndefined();
  });

  it('some registers failing keeps the values and says how many are missing', () => {
    const result = formatResults('Grid Meter Status', [ok('a'), err('b')]);
    expect(result.isError).toBeUndefined();
    const text = textOf(result);
    expect(text).toContain('**a**: 5 W');
    expect(text).toContain('1 of 2 registers could not be read');
  });
});
