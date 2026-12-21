import { Injectable } from '@nestjs/common';

import type { OneCDocument, OneCDocumentKind, ReceiptLine } from './onec-sales.types';

import { AppConfigService } from '../config/app-config.service';
import { ONEC_DOCUMENTS_TIMEOUT_MS } from './onec-sales.constants';
import { parseOneCDocuments, parseReceiptLines } from './parse-onec-documents';

type Page = { pages: number; items: unknown };
type Period = { from: string; to: string };

/** Read-only GETs of 1С documents (sales, returns, receipt invoices); credentials stay in the server's .env. */
@Injectable()
export class OneCDocumentsClient {
  constructor(private readonly appConfig: AppConfigService) {}

  /** Sales or returns of a period of at most 31 days (dates YYYY-MM-DD, both included). */
  async documents(params: Period & { kind: OneCDocumentKind }): Promise<OneCDocument[]> {
    return parseOneCDocuments(await this.allPages(`/${params.kind}?from=${params.from}&to=${params.to}`));
  }

  /** Receipt invoice lines of a period of at most 31 days. */
  async receipts(period: Period): Promise<ReceiptLine[]> {
    return parseReceiptLines(await this.allPages(`/receipts?from=${period.from}&to=${period.to}`));
  }

  private async allPages(path: string): Promise<unknown[]> {
    const items: unknown[] = [];
    for (let page = 1, pages = 1; page <= pages; page++) {
      const answer = await this.get(`${path}&page=${page}`);
      if (Array.isArray(answer.items)) items.push(...answer.items);
      pages = answer.pages;
    }
    return items;
  }

  private async get(path: string): Promise<Page> {
    const config = this.appConfig.getOneCStockConfig();
    if (!config) throw new Error('1С is not configured');
    const response = await fetch(`${config.url}${path}`, {
      headers: { Authorization: `Basic ${Buffer.from(`${config.user}:${config.password}`).toString('base64')}`, Accept: 'application/json' },
      signal: AbortSignal.timeout(ONEC_DOCUMENTS_TIMEOUT_MS),
    });
    if (!response.ok) throw new Error(`1С answered ${response.status} to ${path.split('?')[0]}`);
    const body = (await response.json()) as { pages?: unknown; items?: unknown } | null;
    return { pages: typeof body?.pages === 'number' ? body.pages : 1, items: body?.items };
  }
}
