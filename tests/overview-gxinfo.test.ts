import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { createServer } from '../src/server.js';
import { VictronModbusClient } from '../src/modbus/client.js';
import { systemRegisters } from '../src/registers/index.js';
import { createSimulatorServer, type SimulatorServer } from '../scripts/modbus-simulator.js';
import { resetConfigForTesting } from '../src/config.js';

// Regression tests:
// - VictronModbusClient.readRegisters sorted its input by address and returned
//   results in that order, while callers map results back by input index. In
//   victron_system_overview (unsorted address list) every group heading was
//   paired with another group's values (e.g. "Battery" showed PV AC-coupled).
// - victron_gx_info printed the raw `host`/`port` arguments, so with the
//   VICTRON_HOST / VICTRON_MODBUS_PORT fallback it reported "undefined".

const TEST_PORT = 15504;
const ENV_KEYS = ['VICTRON_TRANSPORT', 'VICTRON_HOST', 'VICTRON_MODBUS_PORT', 'VICTRON_MQTT_PORT', 'VICTRON_PORTAL_ID', 'VICTRON_UNIT_ID'];

let simulator: SimulatorServer;
const originalEnv = { ...process.env };

beforeAll(async () => {
  simulator = await createSimulatorServer(TEST_PORT);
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

describe('VictronModbusClient.readRegisters ordering', () => {
  it('returns results in the order the registers were requested', async () => {
    const wanted = [840, 850, 808, 811, 817, 820, 823, 855, 5400];
    const registers = wanted
      .map(a => systemRegisters.registers.find(r => r.address === a))
      .filter((r): r is NonNullable<typeof r> => r !== undefined);
    expect(registers.length).toBe(wanted.length);

    const client = new VictronModbusClient();
    await client.connect('127.0.0.1', TEST_PORT);
    client.setUnitId(100);
    const results = await client.readRegisters(registers);
    await client.close();

    expect(results.map(r => r.name)).toEqual(registers.map(r => r.name));
  });
});

describe('victron_system_overview grouping', () => {
  const GROUPS: Record<string, number[]> = {
    'Battery': [840, 841, 842, 843, 844, 845, 846],
    'Solar (DC-coupled)': [850, 851],
    'PV AC Output': [808, 809, 810],
    'PV AC Input': [811, 812, 813],
    'AC Consumption': [817, 818, 819],
    'Grid': [820, 821, 822, 826],
    'Generator': [823, 824, 825],
    'DC System': [855, 860, 865, 866],
    'Dynamic ESS': [5400, 5401, 5402, 5404, 5406, 5407],
  };

  it('puts every reading under the group its register belongs to', async () => {
    const client = await createTestClient();
    const result = await client.callTool({
      name: 'victron_system_overview',
      arguments: { host: '127.0.0.1', port: TEST_PORT },
    });
    await client.close();

    expect(result.isError).not.toBe(true);
    const readings = (result.structuredContent as { readings: Array<{ group: string; name: string }> }).readings;
    expect(readings.length).toBeGreaterThan(0);

    for (const reading of readings) {
      const reg = systemRegisters.registers.find(r => r.name === reading.name);
      expect(reg, reading.name).toBeDefined();
      expect(GROUPS[reading.group], `${reading.name} in ${reading.group}`).toContain(reg!.address);
    }

    // The text output must follow the same grouping.
    const text = textOf(result);
    const battery = text.split('## Battery')[1]?.split('##')[0] ?? '';
    expect(battery).not.toMatch(/AC-coupled|Consumption|Grid/);
  });
});

describe('victron_gx_info connection details', () => {
  it('reports the host and port actually used when they come from env vars', async () => {
    process.env['VICTRON_HOST'] = '127.0.0.1';
    process.env['VICTRON_MODBUS_PORT'] = String(TEST_PORT);
    resetConfigForTesting();

    const client = await createTestClient();
    const result = await client.callTool({ name: 'victron_gx_info', arguments: {} });
    await client.close();

    expect(result.isError).not.toBe(true);
    const text = textOf(result);
    expect(text).not.toContain('undefined');
    expect(text).toContain('**IP Address**: 127.0.0.1');
    expect(text).toContain(`**Modbus TCP Port**: ${TEST_PORT}`);
  });

  it('reports explicit host and port arguments', async () => {
    const client = await createTestClient();
    const result = await client.callTool({
      name: 'victron_gx_info',
      arguments: { host: '127.0.0.1', port: TEST_PORT },
    });
    await client.close();

    const text = textOf(result);
    expect(text).toContain('**IP Address**: 127.0.0.1');
    expect(text).toContain(`**Modbus TCP Port**: ${TEST_PORT}`);
  });
});
