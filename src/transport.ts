import type { RegisterDefinition, RegisterReadResult } from './modbus/types.js';
import { withModbusClient } from './modbus/client.js';
import { withMqttClient } from './mqtt/client.js';
import { findUnitId } from './modbus/probe.js';

export interface ModbusParams {
  transport: 'modbus';
  host: string;
  port: number;
  unitId: number;
  /** unitId is the tool's default, not the caller's: try other unit IDs if nothing answers there. */
  autoUnitId?: boolean;
}

export interface MqttParams {
  transport: 'mqtt';
  host: string;
  port: number;
  portalId: string;
  deviceInstance?: string | number;
}

export type ConnectionParams = ModbusParams | MqttParams;

export interface DeviceReadResult {
  results: RegisterReadResult[];
  /** Modbus unit ID the results came from. */
  unitId?: number;
  /** The tool default did not answer and unitId was found by probing. */
  autoDetected?: boolean;
  /** Unit ID that was tried first. */
  requestedUnitId?: number;
  service: string;
}

export function allFailed(results: RegisterReadResult[]): boolean {
  return results.length > 0 && results.every(r => r.value === 'Error reading register');
}

export async function readDevice(
  params: ConnectionParams,
  service: string,
  registers: RegisterDefinition[],
): Promise<DeviceReadResult> {
  if (params.transport === 'modbus') {
    return withModbusClient(params.host, params.port, params.unitId, async (client) => {
      const first = await client.readRegisters(registers);
      if (!params.autoUnitId || !allFailed(first)) {
        return { results: first, unitId: params.unitId, requestedUnitId: params.unitId, service };
      }

      const found = await findUnitId(client, service, registers, [params.unitId]);
      if (found === undefined) {
        client.setUnitId(params.unitId);
        return { results: first, unitId: params.unitId, requestedUnitId: params.unitId, service };
      }

      const results = await client.readRegisters(registers);
      return { results, unitId: found, autoDetected: true, requestedUnitId: params.unitId, service };
    });
  }

  const results = await withMqttClient(params.host, params.port, params.portalId, async (client) => {
    if (params.deviceInstance !== undefined) {
      return client.readRegisters(service, params.deviceInstance, registers);
    }
    return client.readRegistersWildcard(service, registers);
  });
  return { results, service };
}

export async function readDeviceRegisters(
  params: ConnectionParams,
  service: string,
  registers: RegisterDefinition[],
): Promise<RegisterReadResult[]> {
  return (await readDevice(params, service, registers)).results;
}
