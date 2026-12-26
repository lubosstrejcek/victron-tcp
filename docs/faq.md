# FAQ

<details>
<summary><strong>What hardware do I need?</strong></summary>

Any Victron GX device (Ekrano, Cerbo, Venus GX, CCGX, etc.) on the same local network. Enable MQTT Access or Modbus TCP in the GX settings (Settings → Integrations; Settings → Services on older Venus OS). Do not assume MQTT is on: a GX can refuse port 1883 until MQTT Access is enabled. No cloud account or VRM portal access is required.
</details>

<details>
<summary><strong>How do I enable Modbus TCP on the GX device?</strong></summary>

On the GX device, go to **Settings → Services → Modbus TCP** and enable it. On Venus OS 3.x, the path may be **Settings → Integrations → Modbus TCP server**. The default port is 502.
</details>

<details>
<summary><strong>How do I find the IP address of my GX device?</strong></summary>

Use `victron_network_scan` to automatically scan your local network for GX devices. It probes for Modbus TCP and MQTT ports and verifies Victron devices. Alternatively, check your router's DHCP client list, look on the GX device under **Settings → Ethernet** or **Settings → WiFi**, or try `ping venus.local` if mDNS is supported.
</details>

<details>
<summary><strong>What are unit IDs and how do I find them?</strong></summary>

Unit IDs are Modbus addresses that identify specific devices on the GX bus. Unit ID 100 is always the system overview, and it also reaches device instance 0 of other services (a VE.Can grid meter with instance 0 answers grid registers on unit 100). Other devices get IDs from their device instance. Device tools find the unit ID themselves when you omit `unitId`; `victron_discover` lists them all, or check the GX at **Settings → Integrations → Modbus TCP → Available services**.
</details>

<details>
<summary><strong>Should I use Modbus TCP or MQTT?</strong></summary>

Both transports return identical data. **MQTT** doesn't need unit IDs and auto-discovers devices, but MQTT Access has to be enabled on the GX. **Modbus TCP** gives you raw register access and works with `victron_read_register` for advanced debugging. If you're unsure, run `victron_setup` — it tests both and recommends the best one.
</details>

<details>
<summary><strong>What is a portal ID and how do I find it?</strong></summary>

The portal ID is a unique identifier for your Venus OS installation (a 12-character hex string, like a MAC address). It's used as the root of all MQTT topics. Run `victron_mqtt_discover` to auto-detect it, or find it on the GX device under **Settings → VRM online portal → VRM Portal ID**.
</details>

<details>
<summary><strong>Can I use MQTT without knowing device instance numbers?</strong></summary>

Yes. When you omit the `deviceInstance` parameter, the server uses MQTT wildcard subscriptions (`+`) to automatically find the first matching device for each service type. This works for most setups. If you have multiple devices of the same type, specify the instance to target a specific one.
</details>

<details>
<summary><strong>Can this MCP server control my system (write values)?</strong></summary>

Not yet. Phase 1 is read-only — all tools are annotated with `readOnlyHint: true`. Phase 2 will add write support for ESS mode control, grid setpoints, charge current limits, and relay control.
</details>

<details>
<summary><strong>Does this work with the Victron EV Charging Station (EVCS)?</strong></summary>

Yes, fully. Two options: (1) Use `victron_evcs_status` to connect directly to the EVCS device's own Modbus TCP server (42 registers). (2) Read the 17 GX-proxied registers via `victron_read_category` with category "evcharger" if the EVCS is connected through a GX device.
</details>

<details>
<summary><strong>How many registers does this cover?</strong></summary>

901 registers across 33 device categories — the complete official CCGX Modbus TCP register list v3.60 (Rev 50) with 859 registers, plus 42 registers for direct EV Charging Station connections.
</details>

<details>
<summary><strong>Is this safe to use? Can it damage my system?</strong></summary>

Yes, it's safe. Phase 1 is completely read-only. The server never writes to any registers. All tools are annotated with `readOnlyHint: true` and `destructiveHint: false`.
</details>

<details>
<summary><strong>Does this work with Venus OS Large on a Raspberry Pi?</strong></summary>

Yes. Any device running Venus OS works — including Raspberry Pi installations running Venus OS Large.
</details>

<details>
<summary><strong>What MCP clients are supported?</strong></summary>

Any MCP client that supports stdio transport: Claude Code, Claude Desktop, Cursor, Windsurf, Cline, and others. See the [Setup Guide](setup.md) for per-client instructions.
</details>

<details>
<summary><strong>Do I need to pass the host and transport on every tool call?</strong></summary>

No. Set environment variables (`VICTRON_HOST`, `VICTRON_TRANSPORT`, `VICTRON_PORTAL_ID`) in your MCP client config and they'll be used as defaults. Tool arguments override env vars when provided.
</details>

<details>
<summary><strong>What is MCP (Model Context Protocol)?</strong></summary>

[MCP](https://modelcontextprotocol.io) is an open standard that lets AI assistants call external tools. This server exposes Victron device data as MCP tools — the AI decides which tool to call based on your question, reads the data, and presents it in a readable format. You don't need to know register addresses or device protocols.
</details>

<details>
<summary><strong>Can I use this with Home Assistant or Node-RED?</strong></summary>

This server is designed for AI assistants via MCP, not for general-purpose automation. For Home Assistant, use the [Victron integration](https://www.home-assistant.io/integrations/victron/) or direct Modbus TCP. For Node-RED, use the modbus or MQTT nodes directly. This server adds value when you want an AI to interpret and reason about the data.
</details>
