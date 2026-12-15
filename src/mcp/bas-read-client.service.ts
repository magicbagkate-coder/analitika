import { Injectable, Logger } from '@nestjs/common';

import type { BasPing, BasProduct, FullList } from './mcp.types';

import { AppConfigService } from '../config/app-config.service';
import { toBasProducts } from './bas-product';
import { BAS_REQUEST_TIMEOUT_MS, FULL_LIST_CACHE_MS } from './mcp.constants';

/**
 * The only door of the MCP service to 1С (BAS): GET requests only, the credentials come from the server's .env and
 * never leave this class. Every row handed out passes the whitelist of toBasProduct.
 */
@Injectable()
export class BasReadClient {
  private readonly logger = new Logger(BasReadClient.name);
  private lastSuccessAt: Date | null = null;
  private fullList: FullList | null = null;
  private loading: Promise<FullList> | null = null;

  constructor(private readonly appConfig: AppConfigService) {}

  /** /ping: whether 1С answers, how fast, and the time 1С itself reports. Never throws. */
  async ping(): Promise<BasPing> {
    const started = Date.now();
    try {
      const { status, body } = await this.get('/ping');
      const reported = (body as { updated_at?: unknown } | null)?.updated_at;
      return { available: status === 200, status, latency_ms: Date.now() - started, bas_updated_at: typeof reported === 'string' ? reported : null };
    } catch (error) {
      this.logger.warn(`BAS ping failed: ${(error as Error).message}`);
      return { available: false, status: null, latency_ms: Date.now() - started, bas_updated_at: null };
    }
  }

  async findByArticle(article: string): Promise<BasProduct[]> {
    return this.query(`/stock?article=${encodeURIComponent(article)}`);
  }

  async findByBarcode(barcode: string): Promise<BasProduct[]> {
    return this.query(`/stock?barcode=${encodeURIComponent(barcode)}`);
  }

  /** The whole list from a ten-minute copy; one request at a time reads it (it is ~10 MB). */
  async listAll(): Promise<FullList> {
    if (this.fullList && Date.now() - this.fullList.loadedAt < FULL_LIST_CACHE_MS) return this.fullList;
    this.loading ??= this.loadFullList();
    return this.loading;
  }

  private async loadFullList(): Promise<FullList> {
    try {
      this.fullList = { rows: await this.query('/stock/all'), loadedAt: Date.now() };
      return this.fullList;
    } finally {
      this.loading = null;
    }
  }

  /** What this server knows about its own reads, for the «last update» tool. */
  status(): { lastSuccessAt: Date | null; fullListLoadedAt: Date | null; fullListRows: number } {
    return { lastSuccessAt: this.lastSuccessAt, fullListLoadedAt: this.fullList ? new Date(this.fullList.loadedAt) : null, fullListRows: this.fullList?.rows.length ?? 0 };
  }

  private async query(path: string): Promise<BasProduct[]> {
    const { status, body } = await this.get(path);
    if (status !== 200) throw new Error(`BAS answered ${status}`);
    return toBasProducts(body);
  }

  private async get(path: string): Promise<{ status: number; body: unknown }> {
    const config = this.appConfig.getOneCStockConfig();
    if (!config) throw new Error('BAS is not configured');
    const response = await fetch(`${config.url}${path}`, {
      method: 'GET',
      headers: { Authorization: `Basic ${Buffer.from(`${config.user}:${config.password}`).toString('base64')}`, Accept: 'application/json' },
      signal: AbortSignal.timeout(BAS_REQUEST_TIMEOUT_MS),
    });
    const body: unknown = await response.json().catch(() => null);
    if (response.ok) this.lastSuccessAt = new Date();
    return { status: response.status, body };
  }
}
