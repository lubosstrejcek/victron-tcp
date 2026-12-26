import { z } from 'zod';
import type { CallToolResult } from '@modelcontextprotocol/sdk/types.js';
import type { RegisterReadResult } from '../modbus/types.js';
import type { ConnectionParams, DeviceReadResult } from '../transport.js';
import { config } from '../config.js';

export const hostSchema = z.string().min(1).optional().describe('GX device IP address or hostname. Defaults to VICTRON_HOST env var.');
export const portSchema = z.number().int().min(1).max(65535).optional().describe('Modbus TCP port. Defaults to VICTRON_MODBUS_PORT env var or 502.');
export const unitIdSchema = z.number().int().min(0).max(247).describe('Modbus unit ID');
/**
 * Optional unit ID for a device tool. When omitted, the tool tries its usual
 * unit ID first and then probes for the device (see readDevice in transport.ts).
 */
export function deviceUnitIdSchema(defaultUnitId: number, what: string) {
  return unitIdSchema.optional().describe(
    `Modbus unit ID for ${what}. Omit it: the tool tries ${defaultUnitId} and, if no such device answers there, finds the unit ID itself.`,
  );
}
export const addressSchema = z.number().int().min(0).max(65535).describe('Starting register address');
export const countSchema = z.number().int().min(1).max(125).default(1).describe('Number of registers (words) to read');

export const transportSchema = z.enum(['modbus', 'mqtt']).optional().describe(
  'Transport protocol. Defaults to VICTRON_TRANSPORT env var or "modbus".',
);
export const mqttHostSchema = z.string().optional().describe(
  'MQTT broker host. Defaults to the "host" parameter or VICTRON_HOST env var.',
);
export const mqttPortSchema = z.number().int().min(1).max(65535).optional().describe(
  'MQTT broker port. Defaults to VICTRON_MQTT_PORT env var or 1883.',
);
export const portalIdSchema = z.string().optional().describe(
  'Venus OS portal ID for MQTT topics. Use victron_mqtt_discover to find it. Defaults to VICTRON_PORTAL_ID env var.',
);
export const deviceInstanceSchema = z.union([z.string(), z.number()]).optional().describe(
  'MQTT device instance number. If omitted, uses wildcard subscribe to find the first matching device.',
);

export const transportInputSchema = {
  transport: transportSchema,
  mqttHost: mqttHostSchema,
  mqttPort: mqttPortSchema,
  portalId: portalIdSchema,
  deviceInstance: deviceInstanceSchema,
};

// For tools that talk Modbus directly instead of going through buildConnectionParams.
export function requireHost(host?: string): string {
  const resolved = host ?? config.host;
  if (!resolved) {
    throw new Error('Host is required. Provide host or set VICTRON_HOST env var.');
  }
  return resolved;
}

export function buildConnectionParams(input: {
  transport?: string;
  host?: string;
  port?: number;
  unitId?: number;
  mqttHost?: string;
  mqttPort?: number;
  portalId?: string;
  deviceInstance?: string | number;
  /** The tool's usual unit ID; used, with auto-detection, when unitId is omitted. */
  defaultUnitId?: number;
}): ConnectionParams {
  const transport = input.transport ?? config.transport;

  if (transport === 'mqtt') {
    const host = input.mqttHost ?? input.host ?? config.host;
    if (!host) {
      throw new Error('MQTT host is required. Provide mqttHost, host, or set VICTRON_HOST env var.');
    }

    const portalId = input.portalId ?? config.portalId;
    if (!portalId) {
      const configured = config.transport === 'mqtt'
        ? ''
        : ' This server is configured for Modbus TCP: omit "transport" to read over Modbus instead.';
      throw new Error(`Portal ID is required for MQTT. Provide portalId, set VICTRON_PORTAL_ID env var, or run victron_mqtt_discover first.${configured}`);
    }

    return {
      transport: 'mqtt',
      host,
      port: input.mqttPort ?? config.mqttPort,
      portalId,
      deviceInstance: input.deviceInstance,
    };
  }

  const host = input.host ?? config.host;
  if (!host) {
    throw new Error('Host is required. Provide host or set VICTRON_HOST env var.');
  }

  const autoUnitId = input.unitId === undefined && input.defaultUnitId !== undefined;
  return {
    transport: 'modbus',
    host,
    port: input.port ?? config.modbusPort,
    unitId: input.unitId ?? input.defaultUnitId ?? config.unitId ?? 100,
    ...(autoUnitId ? { autoUnitId: true } : {}),
  };
}

const READ_ERROR = 'Error reading register';

export function formatResults(
  title: string,
  results: RegisterReadResult[],
  meta?: Pick<DeviceReadResult, 'unitId' | 'autoDetected' | 'requestedUnitId' | 'service'>,
): CallToolResult {
  const failed = results.filter(r => r.value === READ_ERROR).length;

  // Every read failed: no device of this kind answers on that unit ID. Say so
  // as an error, instead of a list of "Error reading register" values that
  // reads like data.
  if (results.length > 0 && failed === results.length) {
    const where = meta?.unitId !== undefined ? ` on Modbus unit ID ${meta.unitId}` : '';
    return {
      content: [{
        type: 'text',
        text: `Error: ${title}: none of the ${results.length} registers could be read${where}. ` +
          `No ${meta?.service ?? 'such'} device answers there. ` +
          'Run victron_discover to list the devices and their unit IDs, then pass unitId.',
      }],
      isError: true,
    };
  }

  const lines: string[] = [`# ${title}\n`];
  if (meta?.autoDetected) {
    lines.push(`_Unit ID ${meta.unitId} (found automatically; nothing answered on ${meta.requestedUnitId})._\n`);
  }
  const headerLines = lines.length;

  for (const result of results) {
    if (result.value === 'Not available' || result.value === READ_ERROR) continue;
    const val = result.enumLabel ?? `${result.value}${result.unit ? ' ' + result.unit : ''}`;
    lines.push(`- **${result.description}**: ${val}`);
  }

  if (lines.length === headerLines) {
    lines.push('No data available. The device may be disconnected or the unit ID may be incorrect.');
  }

  if (failed > 0) {
    lines.push(`\n${failed} of ${results.length} registers could not be read and are left out.`);
  }

  return {
    content: [{ type: 'text', text: lines.join('\n') }],
    structuredContent: {
      readings: results,
      ...(meta?.unitId !== undefined ? { unitId: meta.unitId } : {}),
    },
  };
}

function enrichErrorMessage(message: string): string {
  if (message.includes('ECONNREFUSED')) {
    const portMatch = message.match(/:(\d+)/);
    const port = portMatch?.[1];
    if (port === '502') {
      return `${message}\n\nEnsure Modbus TCP is enabled on the GX device: Settings → Services → Modbus TCP.`;
    }
    if (port === '1883') {
      return `${message}\n\nThe GX refused MQTT on port 1883. Its local MQTT broker is off unless enabled: Settings → Integrations → MQTT Access (Settings → Services on older Venus OS); plain port 1883 may also need a less strict Local network security profile. Or use transport "modbus" if Modbus TCP is enabled.`;
    }
    return `${message}\n\nConnection refused. Verify the host IP and that the target service is running.`;
  }

  if (message.includes('EHOSTUNREACH') || message.includes('ENETUNREACH') || message.includes('EHOSTDOWN')) {
    return `${message}\n\nHost unreachable. Verify the IP address and that this machine is on the same network/VLAN as the GX device.`;
  }

  if (message.includes('ETIMEDOUT') || message.includes('Connection timeout') || message.includes('Timed Out')) {
    return `${message}\n\nConnection timed out. The device may be off, on a different subnet, or blocked by a firewall.`;
  }

  if (message.includes('Portal ID discovery timeout')) {
    return `${message}\n\nNo MQTT data received. Verify that MQTT Access is enabled on the GX (Settings → Integrations, or Settings → Services on older Venus OS) and that the port is correct.`;
  }

  return message;
}

export function errorResult(error: unknown): CallToolResult {
  const raw = error instanceof Error ? error.message : String(error);
  const message = enrichErrorMessage(raw);
  return {
    content: [{ type: 'text', text: `Error: ${message}` }],
    isError: true,
  };
}

export const READ_ONLY_ANNOTATIONS = {
  readOnlyHint: true,
  destructiveHint: false,
  idempotentHint: true,
  openWorldHint: false,
} as const;

export const DISCOVERY_ANNOTATIONS = {
  readOnlyHint: true,
  destructiveHint: false,
  idempotentHint: true,
  openWorldHint: true,
} as const;

export const WRITE_ANNOTATIONS = {
  readOnlyHint: false,
  destructiveHint: true,
  idempotentHint: false,
  openWorldHint: false,
} as const;
