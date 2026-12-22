import { Injectable, Logger } from '@nestjs/common';

import type { RpcRequest, RpcResponse } from './mcp.types';

import { BasReadClient } from './bas-read-client.service';
import { ManagerMetricsService } from './manager-metrics.service';
import { SheetReaderService } from './sheets/sheet-reader.service';
import { MCP_PROTOCOL_VERSIONS, MCP_SERVER_NAME, MCP_SERVER_VERSION } from './mcp.constants';
import { MCP_TOOLS, runTool } from './mcp-tools';
import { DashboardDataService } from '../dashboard/dashboard-data.service';
import { DashboardPanelsService } from '../dashboard/dashboard-panels.service';
import { DASHBOARD_TOOLS, runDashboardTool } from '../dashboard/dashboard-tools';
import { isWidgetUri, readWidget, WIDGET_RESOURCE } from '../dashboard/dashboard-widget';

const INVALID_REQUEST = -32600;
const METHOD_NOT_FOUND = -32601;
const INVALID_PARAMS = -32602;

const reply = (id: RpcRequest['id'], result: unknown): RpcResponse => ({ jsonrpc: '2.0', id: id ?? null, result });
const fail = (id: RpcRequest['id'], code: number, message: string): RpcResponse => ({ jsonrpc: '2.0', id: id ?? null, error: { code, message } });

/**
 * The Model Context Protocol, stateless Streamable HTTP, read-only (owner, 2026-12-15: another assistant reads BAS
 * data through this server). Returns null for a notification, which gets no answer.
 */
@Injectable()
export class McpService {
  private readonly logger = new Logger(McpService.name);

  constructor(
    private readonly bas: BasReadClient,
    private readonly sheets: SheetReaderService,
    private readonly managers: ManagerMetricsService,
    private readonly dashboard: DashboardDataService,
    private readonly panels: DashboardPanelsService,
  ) {}

  async handleMessage(body: unknown): Promise<RpcResponse | null> {
    if (typeof body !== 'object' || body === null || Array.isArray(body)) return fail(null, INVALID_REQUEST, 'send one JSON-RPC request at a time');
    const request = body as RpcRequest;
    if (request.jsonrpc !== '2.0' || typeof request.method !== 'string') return fail(request.id, INVALID_REQUEST, 'not a JSON-RPC 2.0 request');
    if (request.id === undefined) return null;
    return this.dispatch(request);
  }

  private async dispatch(request: RpcRequest): Promise<RpcResponse> {
    const { id, method } = request;
    if (method === 'initialize') return reply(id, this.initializeResult(request.params));
    if (method === 'ping') return reply(id, {});
    if (method === 'tools/list') return reply(id, { tools: [...MCP_TOOLS, ...DASHBOARD_TOOLS] });
    if (method === 'tools/call') return this.callTool(request);
    if (method === 'resources/list') return reply(id, { resources: [WIDGET_RESOURCE] });
    if (method === 'resources/templates/list') return reply(id, { resourceTemplates: [] });
    if (method === 'resources/read') return this.readResource(request);
    return fail(id, METHOD_NOT_FOUND, `unknown method "${method}"`);
  }

  private readResource(request: RpcRequest): RpcResponse {
    const uri = (request.params as { uri?: unknown } | undefined)?.uri;
    return isWidgetUri(uri) ? reply(request.id, readWidget(uri)) : fail(request.id, INVALID_PARAMS, 'unknown resource');
  }

  private initializeResult(params: unknown): unknown {
    const wanted = (params as { protocolVersion?: unknown } | undefined)?.protocolVersion;
    const version = MCP_PROTOCOL_VERSIONS.find((supported) => supported === wanted) ?? MCP_PROTOCOL_VERSIONS[0];
    return {
      protocolVersion: version,
      capabilities: { tools: { listChanged: false }, resources: { listChanged: false } },
      serverInfo: { name: MCP_SERVER_NAME, version: MCP_SERVER_VERSION },
      instructions: 'MagicBag business data: live prices and stock from BAS (1С, read-only), the business Google Sheets (statistics, products, touches, SMM orders, shift schedule), manager quality (reply speed, dialog scores) and the director\'s dashboard (get_dashboard). The only writes are on that dashboard: panels (save_dashboard_panel, add_dashboard_rows, delete_dashboard_panel), e.g. ad figures the director gives, and the page arrangement — which live blocks and panels sit on which tab, in what order, which are hidden (get_dashboard_layout, set_dashboard_layout, reset_dashboard_layout). No purchase prices, no customer personal data.',
    };
  }

  private async callTool(request: RpcRequest): Promise<RpcResponse> {
    const params = request.params as { name?: unknown; arguments?: unknown } | undefined;
    if (typeof params?.name !== 'string') return fail(request.id, INVALID_PARAMS, 'tools/call needs a tool name');
    const input = typeof params.arguments === 'object' && params.arguments !== null && !Array.isArray(params.arguments) ? (params.arguments as { [key: string]: unknown }) : {};
    const dashboard = await this.tryDashboardTool({ name: params.name, input });
    return reply(request.id, dashboard ?? (await runTool({ name: params.name, input, bas: this.bas, sheets: this.sheets, managers: this.managers })));
  }

  private async tryDashboardTool(params: { name: string; input: { [key: string]: unknown } }): Promise<unknown> {
    try {
      return await runDashboardTool({ ...params, data: this.dashboard, panels: this.panels });
    } catch (error) {
      this.logger.warn(`Dashboard tool ${params.name} failed: ${(error as Error).message}`);
      return { content: [{ type: 'text', text: JSON.stringify({ error: 'The dashboard is not reachable right now, try again later' }) }], isError: true };
    }
  }
}
