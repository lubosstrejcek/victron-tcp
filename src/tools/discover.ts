import { z } from 'zod';
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { VictronModbusClient } from '../modbus/client.js';
import { allCategories } from '../registers/index.js';
import { hostSchema, portSchema, unitIdSchema, requireHost, errorResult, DISCOVERY_ANNOTATIONS } from './helpers.js';
import { config } from '../config.js';
import { PROBE_REGISTERS, COMMON_UNIT_IDS } from '../modbus/probe.js';

const deviceSchema = z.object({
  unitId: z.number(),
  service: z.string(),
  description: z.string(),
});

function buildScanOrder(start: number, end: number): number[] {
  const seen = new Set<number>();
  const order: number[] = [];

  for (const id of COMMON_UNIT_IDS) {
    if (id >= start && id <= end && !seen.has(id)) {
      order.push(id);
      seen.add(id);
    }
  }

  for (let id = start; id <= end; id++) {
    if (!seen.has(id)) {
      order.push(id);
    }
  }

  return order;
}

export function registerDiscoverTools(server: McpServer): void {
  server.registerTool(
    'victron_discover',
    {
      title: 'Discover Devices',
      description: 'Discover connected Victron devices via Modbus TCP by probing unit IDs. Scans a range of unit IDs to find active devices and identify their service type. Modbus only — for MQTT discovery use victron_mqtt_discover instead. This is the first tool you should use with Modbus transport to find what devices are available and their unit IDs.',
      inputSchema: {
        host: hostSchema,
        port: portSchema,
        startUnitId: unitIdSchema.default(0).describe('Start of unit ID range to scan (default: 0)'),
        endUnitId: unitIdSchema.default(247).describe('End of unit ID range to scan (default: 247)'),
      },
      outputSchema: {
        devices: z.array(deviceSchema),
      },
      annotations: DISCOVERY_ANNOTATIONS,
    },
    async ({ host, port, startUnitId, endUnitId }) => {
      const client = new VictronModbusClient();
      const found: Array<{ unitId: number; service: string; description: string }> = [];

      try {
        await client.connect(requireHost(host), port ?? config.modbusPort);

        const scanOrder = buildScanOrder(startUnitId, endUnitId);

        for (const unitId of scanOrder) {
          client.setUnitId(unitId);
          // Unit IDs 100 and 0 reach device instance 0 of every service (the
          // system service, but also e.g. a grid meter with instance 0), so
          // probe them for all services instead of stopping at the first hit.
          const instanceZero = unitId === 100 || unitId === 0;

          for (const [service, probe] of Object.entries(PROBE_REGISTERS)) {
            // Unit 0 mirrors unit 100; don't list the same device twice.
            if (unitId === 0 && found.some(d => d.unitId === 100 && d.service === service)) continue;
            try {
              await client.readRawRegisters(probe.address, probe.words);
              const category = allCategories.find(c => c.service === service);
              found.push({
                unitId,
                service,
                description: category?.description ?? service,
              });
              if (!instanceZero) break;
            } catch {
              // Not available at this unit ID
            }
          }
        }
      } catch (error) {
        return errorResult(error);
      } finally {
        await client.close();
      }

      if (found.length === 0) {
        return {
          content: [{
            type: 'text',
            text: 'No devices found. Make sure Modbus TCP is enabled on the GX device (Settings → Services → Modbus TCP).',
          }],
        };
      }

      const lines = ['# Discovered Victron Devices\n'];
      lines.push('| Unit ID | Service | Description |');
      lines.push('|---------|---------|-------------|');
      for (const device of found) {
        lines.push(`| ${device.unitId} | ${device.service} | ${device.description} |`);
      }

      lines.push('\nUse the unit ID with the corresponding tool to read device data.');
      lines.push('For example: `victron_battery_status` with the battery unit ID.');
      lines.push('\nFor categories without a dedicated tool (digital inputs, genset, PV inverter, settings, GPS, etc.), use `victron_read_category` with the service name.');

      return {
        content: [{ type: 'text', text: lines.join('\n') }],
        structuredContent: { devices: found },
      };
    },
  );
}
