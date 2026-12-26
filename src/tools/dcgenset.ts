import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { dcgensetRegisters } from '../registers/index.js';
import { readDevice } from '../transport.js';
import { hostSchema, portSchema, deviceUnitIdSchema, transportInputSchema, buildConnectionParams, formatResults, errorResult, READ_ONLY_ANNOTATIONS } from './helpers.js';
import { outputSchemas } from './output_schemas.js';

export function registerDcgensetTools(server: McpServer): void {
  server.registerTool(
    'victron_dcgenset_status',
    {
      title: 'DC Genset Status',
      description: 'Get DC generator data (Fischer Panda, Hatz fiPMG): DC voltage/current, engine load/speed/RPM, coolant/winding/exhaust temperature, oil pressure, starter battery voltage, status, error codes, and start command. Use victron_discover to find the unit ID.',
      inputSchema: {
        host: hostSchema,
        port: portSchema,
        unitId: deviceUnitIdSchema(100, 'the DC genset'),
        ...transportInputSchema,
      },
      outputSchema: outputSchemas.readings,
      annotations: READ_ONLY_ANNOTATIONS,
    },
    async ({ host, port, unitId, transport, mqttHost, mqttPort, portalId, deviceInstance }) => {
      try {
        const params = buildConnectionParams({ transport, host, port, unitId, defaultUnitId: 100, mqttHost, mqttPort, portalId, deviceInstance });
        const read = await readDevice(params, dcgensetRegisters.service, dcgensetRegisters.registers);
        return formatResults('DC Genset Status', read.results, read);
      } catch (error) {
        return errorResult(error);
      }
    },
  );
}
