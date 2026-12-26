import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { acloadRegisters } from '../registers/index.js';
import { readDevice } from '../transport.js';
import { hostSchema, portSchema, deviceUnitIdSchema, transportInputSchema, buildConnectionParams, formatResults, errorResult, READ_ONLY_ANNOTATIONS } from './helpers.js';
import { outputSchemas } from './output_schemas.js';

export function registerAcloadTools(server: McpServer): void {
  server.registerTool(
    'victron_acload_status',
    {
      title: 'AC Load / Current Sensor',
      description: 'Get AC load and current sensor data: per-phase power, voltage, current, energy totals, frequency, and power factor. Used for AC current sensors measuring PV inverter output or other AC loads. Use victron_discover to find the unit ID.',
      inputSchema: {
        host: hostSchema,
        port: portSchema,
        unitId: deviceUnitIdSchema(100, 'the AC load sensor'),
        ...transportInputSchema,
      },
      outputSchema: outputSchemas.readings,
      annotations: READ_ONLY_ANNOTATIONS,
    },
    async ({ host, port, unitId, transport, mqttHost, mqttPort, portalId, deviceInstance }) => {
      try {
        const params = buildConnectionParams({ transport, host, port, unitId, defaultUnitId: 100, mqttHost, mqttPort, portalId, deviceInstance });
        const read = await readDevice(params, acloadRegisters.service, acloadRegisters.registers);
        return formatResults('AC Load / Current Sensor', read.results, read);
      } catch (error) {
        return errorResult(error);
      }
    },
  );
}
