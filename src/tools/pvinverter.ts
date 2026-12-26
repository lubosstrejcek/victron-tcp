import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { pvinverterRegisters } from '../registers/index.js';
import { readDevice } from '../transport.js';
import { hostSchema, portSchema, deviceUnitIdSchema, transportInputSchema, buildConnectionParams, formatResults, errorResult, READ_ONLY_ANNOTATIONS } from './helpers.js';
import { outputSchemas } from './output_schemas.js';

export function registerPvinverterTools(server: McpServer): void {
  server.registerTool(
    'victron_pvinverter_status',
    {
      title: 'PV Inverter Status',
      description: 'Get AC-coupled PV inverter data (SolarEdge, Fronius, ABB, etc.): power per phase, voltage, current, energy totals, frequency, position, serial, and power limit. unitId is optional: if omitted the tool finds the PV inverter itself.',
      inputSchema: {
        host: hostSchema,
        port: portSchema,
        unitId: deviceUnitIdSchema(31, 'the PV inverter'),
        ...transportInputSchema,
      },
      outputSchema: outputSchemas.readings,
      annotations: READ_ONLY_ANNOTATIONS,
    },
    async ({ host, port, unitId, transport, mqttHost, mqttPort, portalId, deviceInstance }) => {
      try {
        const params = buildConnectionParams({ transport, host, port, unitId, defaultUnitId: 31, mqttHost, mqttPort, portalId, deviceInstance });
        const read = await readDevice(params, pvinverterRegisters.service, pvinverterRegisters.registers);
        return formatResults('PV Inverter Status', read.results, read);
      } catch (error) {
        return errorResult(error);
      }
    },
  );
}
