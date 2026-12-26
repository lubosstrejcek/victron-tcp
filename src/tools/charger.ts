import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { chargerRegisters } from '../registers/index.js';
import { readDevice } from '../transport.js';
import { hostSchema, portSchema, deviceUnitIdSchema, transportInputSchema, buildConnectionParams, formatResults, errorResult, READ_ONLY_ANNOTATIONS } from './helpers.js';
import { outputSchemas } from './output_schemas.js';

export function registerChargerTools(server: McpServer): void {
  server.registerTool(
    'victron_charger_status',
    {
      title: 'AC Charger Status',
      description: 'Get AC charger data (Skylla-i, Skylla-IP44, Smart IP43, Blue Smart IP22): output voltage/current/temperature for up to 3 outputs, AC current/power, charge state, error code, current limit, and alarms. Use victron_discover to find the unit ID.',
      inputSchema: {
        host: hostSchema,
        port: portSchema,
        unitId: deviceUnitIdSchema(100, 'the charger'),
        ...transportInputSchema,
      },
      outputSchema: outputSchemas.readings,
      annotations: READ_ONLY_ANNOTATIONS,
    },
    async ({ host, port, unitId, transport, mqttHost, mqttPort, portalId, deviceInstance }) => {
      try {
        const params = buildConnectionParams({ transport, host, port, unitId, defaultUnitId: 100, mqttHost, mqttPort, portalId, deviceInstance });
        const read = await readDevice(params, chargerRegisters.service, chargerRegisters.registers);
        return formatResults('AC Charger Status', read.results, read);
      } catch (error) {
        return errorResult(error);
      }
    },
  );
}
