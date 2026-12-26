import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { gridRegisters } from '../registers/index.js';
import { readDevice } from '../transport.js';
import { hostSchema, portSchema, deviceUnitIdSchema, transportInputSchema, buildConnectionParams, formatResults, errorResult, READ_ONLY_ANNOTATIONS } from './helpers.js';
import { outputSchemas } from './output_schemas.js';

export function registerGridTools(server: McpServer): void {
  server.registerTool(
    'victron_grid_status',
    {
      title: 'Grid Meter Status',
      description: 'Get grid meter data: power per phase (L1/L2/L3), voltage, current, frequency, and energy counters (forward/reverse). unitId is optional: if omitted the tool finds the grid meter itself (a VE.Can meter with instance 0 answers on unit 100).',
      inputSchema: {
        host: hostSchema,
        port: portSchema,
        unitId: deviceUnitIdSchema(30, 'the grid meter'),
        ...transportInputSchema,
      },
      outputSchema: outputSchemas.readings,
      annotations: READ_ONLY_ANNOTATIONS,
    },
    async ({ host, port, unitId, transport, mqttHost, mqttPort, portalId, deviceInstance }) => {
      try {
        const params = buildConnectionParams({ transport, host, port, unitId, defaultUnitId: 30, mqttHost, mqttPort, portalId, deviceInstance });
        const read = await readDevice(params, gridRegisters.service, gridRegisters.registers);
        return formatResults('Grid Meter Status', read.results, read);
      } catch (error) {
        return errorResult(error);
      }
    },
  );
}
