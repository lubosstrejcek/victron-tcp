import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { dcdcRegisters } from '../registers/index.js';
import { readDevice } from '../transport.js';
import { hostSchema, portSchema, deviceUnitIdSchema, transportInputSchema, buildConnectionParams, formatResults, errorResult, READ_ONLY_ANNOTATIONS } from './helpers.js';
import { outputSchemas } from './output_schemas.js';

export function registerDcdcTools(server: McpServer): void {
  server.registerTool(
    'victron_dcdc_status',
    {
      title: 'DC-DC Converter Status',
      description: 'Get Orion XS DC-DC converter data: battery voltage/current/temperature, input voltage/power, charge state, error code, switch position, and accumulated Ah. Use victron_discover to find the unit ID.',
      inputSchema: {
        host: hostSchema,
        port: portSchema,
        unitId: deviceUnitIdSchema(100, 'the DC-DC converter'),
        ...transportInputSchema,
      },
      outputSchema: outputSchemas.readings,
      annotations: READ_ONLY_ANNOTATIONS,
    },
    async ({ host, port, unitId, transport, mqttHost, mqttPort, portalId, deviceInstance }) => {
      try {
        const params = buildConnectionParams({ transport, host, port, unitId, defaultUnitId: 100, mqttHost, mqttPort, portalId, deviceInstance });
        const read = await readDevice(params, dcdcRegisters.service, dcdcRegisters.registers);
        return formatResults('DC-DC Converter Status', read.results, read);
      } catch (error) {
        return errorResult(error);
      }
    },
  );
}
