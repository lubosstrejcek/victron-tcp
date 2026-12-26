import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { batteryRegisters } from '../registers/index.js';
import { readDevice } from '../transport.js';
import { hostSchema, portSchema, deviceUnitIdSchema, transportInputSchema, buildConnectionParams, formatResults, errorResult, READ_ONLY_ANNOTATIONS } from './helpers.js';
import { outputSchemas } from './output_schemas.js';

export function registerBatteryTools(server: McpServer): void {
  server.registerTool(
    'victron_battery_status',
    {
      title: 'Battery Status',
      description: 'Get detailed battery monitor data: SOC, voltage, current, power, temperature, cell voltages, time-to-go, history, and alarms. Specify unitId for the battery monitor (check victron_discover to find it).',
      inputSchema: {
        host: hostSchema,
        port: portSchema,
        unitId: deviceUnitIdSchema(247, 'the battery monitor'),
        ...transportInputSchema,
      },
      outputSchema: outputSchemas.readings,
      annotations: READ_ONLY_ANNOTATIONS,
    },
    async ({ host, port, unitId, transport, mqttHost, mqttPort, portalId, deviceInstance }) => {
      try {
        const params = buildConnectionParams({ transport, host, port, unitId, defaultUnitId: 247, mqttHost, mqttPort, portalId, deviceInstance });
        const read = await readDevice(params, batteryRegisters.service, batteryRegisters.registers);
        return formatResults('Battery Monitor Status', read.results, read);
      } catch (error) {
        return errorResult(error);
      }
    },
  );
}
