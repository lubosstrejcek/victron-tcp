import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { inverterRegisters } from '../registers/index.js';
import { readDevice } from '../transport.js';
import { hostSchema, portSchema, deviceUnitIdSchema, transportInputSchema, buildConnectionParams, formatResults, errorResult, READ_ONLY_ANNOTATIONS } from './helpers.js';
import { outputSchemas } from './output_schemas.js';

export function registerInverterTools(server: McpServer): void {
  server.registerTool(
    'victron_inverter_status',
    {
      title: 'Inverter Status',
      description: 'Get standalone inverter data (Phoenix, Inverter RS, VE.Direct inverters): AC output voltage, current, power, frequency, state, and alarms. This is for standalone inverters — for Multi/Quattro, use victron_vebus_status instead.',
      inputSchema: {
        host: hostSchema,
        port: portSchema,
        unitId: deviceUnitIdSchema(232, 'the inverter'),
        ...transportInputSchema,
      },
      outputSchema: outputSchemas.readings,
      annotations: READ_ONLY_ANNOTATIONS,
    },
    async ({ host, port, unitId, transport, mqttHost, mqttPort, portalId, deviceInstance }) => {
      try {
        const params = buildConnectionParams({ transport, host, port, unitId, defaultUnitId: 232, mqttHost, mqttPort, portalId, deviceInstance });
        const read = await readDevice(params, inverterRegisters.service, inverterRegisters.registers);
        return formatResults('Inverter Status', read.results, read);
      } catch (error) {
        return errorResult(error);
      }
    },
  );
}
