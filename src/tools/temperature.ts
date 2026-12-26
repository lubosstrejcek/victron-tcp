import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { temperatureRegisters } from '../registers/index.js';
import { readDevice } from '../transport.js';
import { hostSchema, portSchema, deviceUnitIdSchema, transportInputSchema, buildConnectionParams, formatResults, errorResult, READ_ONLY_ANNOTATIONS } from './helpers.js';
import { outputSchemas } from './output_schemas.js';

export function registerTemperatureTools(server: McpServer): void {
  server.registerTool(
    'victron_temperature',
    {
      title: 'Temperature Sensor',
      description: 'Get temperature sensor data from com.victronenergy.temperature: temperature, type (battery, fridge, generic), humidity, pressure, and status. Note: Battery temperatures measured by inverters/chargers or solar chargers are reported in their own device registers (use victron_vebus_status or victron_solar_status), not here. This tool reads dedicated temperature sensor inputs only. Specify unitId for the temperature sensor (check victron_discover to find it).',
      inputSchema: {
        host: hostSchema,
        port: portSchema,
        unitId: deviceUnitIdSchema(24, 'the temperature sensor'),
        ...transportInputSchema,
      },
      outputSchema: outputSchemas.readings,
      annotations: READ_ONLY_ANNOTATIONS,
    },
    async ({ host, port, unitId, transport, mqttHost, mqttPort, portalId, deviceInstance }) => {
      try {
        const params = buildConnectionParams({ transport, host, port, unitId, defaultUnitId: 24, mqttHost, mqttPort, portalId, deviceInstance });
        const read = await readDevice(params, temperatureRegisters.service, temperatureRegisters.registers);
        return formatResults('Temperature Sensor Status', read.results, read);
      } catch (error) {
        return errorResult(error);
      }
    },
  );
}
