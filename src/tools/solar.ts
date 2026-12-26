import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { solarRegisters } from '../registers/index.js';
import { readDevice } from '../transport.js';
import { hostSchema, portSchema, deviceUnitIdSchema, transportInputSchema, buildConnectionParams, formatResults, errorResult, READ_ONLY_ANNOTATIONS } from './helpers.js';
import { outputSchemas } from './output_schemas.js';

export function registerSolarTools(server: McpServer): void {
  server.registerTool(
    'victron_solar_status',
    {
      title: 'Solar Charger Status',
      description: 'Get solar charger data: PV voltage, current, power, yield today/yesterday/total, charger state, error code, and tracker data. Specify unitId for the solar charger (check victron_discover to find it).',
      inputSchema: {
        host: hostSchema,
        port: portSchema,
        unitId: deviceUnitIdSchema(226, 'the solar charger'),
        ...transportInputSchema,
      },
      outputSchema: outputSchemas.readings,
      annotations: READ_ONLY_ANNOTATIONS,
    },
    async ({ host, port, unitId, transport, mqttHost, mqttPort, portalId, deviceInstance }) => {
      try {
        const params = buildConnectionParams({ transport, host, port, unitId, defaultUnitId: 226, mqttHost, mqttPort, portalId, deviceInstance });
        const read = await readDevice(params, solarRegisters.service, solarRegisters.registers);
        return formatResults('Solar Charger Status', read.results, read);
      } catch (error) {
        return errorResult(error);
      }
    },
  );
}
