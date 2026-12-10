import { Injectable, Logger } from '@nestjs/common';

import { SitniksOrdersService } from '../sitniks-orders/sitniks-orders.service';
import { extractOrderVariant } from './order-variant';

/**
 * Orders that are not shipped yet still sit in the morning 1С stock, so they are taken off it (owner, 2026-12-10:
 * «пусть проверяет открытые заказы и брони»). Status ids of the "Замовлення" funnel, checked 2026-12-09.
 */
const OPEN_ORDER_STATUS_IDS = [28662, 28663, 34571, 34577, 34704, 41193, 41194];
const PAGE_SIZE = 50;
const MAX_PAGES = 40;
const REFRESH_AFTER_MS = 10 * 60 * 1000;
const PAGE_PAUSE_MS = 400;

export type ReservedLine = { variant: string; quantity: number };

const pause = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

@Injectable()
export class ReservedStockService {
  private readonly logger = new Logger(ReservedStockService.name);
  private lines: ReservedLine[] = [];
  private refreshedAt = 0;

  constructor(private readonly ordersService: SitniksOrdersService) {}

  /** The last known reserved quantities; empty until the first refresh. */
  getLines(): ReservedLine[] {
    return this.lines;
  }

  /** True when new numbers were fetched, so the caller can rebuild the products. */
  async refreshIfStale(): Promise<boolean> {
    if (Date.now() - this.refreshedAt < REFRESH_AFTER_MS) return false;
    this.refreshedAt = Date.now();
    try {
      this.lines = await this.fetchLines();
      this.logger.log(`Open orders reserve ${this.lines.reduce((sum, line) => sum + line.quantity, 0)} pcs in ${this.lines.length} variants`);
      return true;
    } catch (error) {
      this.logger.warn(`Could not read open orders, keeping the previous numbers: ${(error as Error).message}`);
      return false;
    }
  }

  private async fetchLines(): Promise<ReservedLine[]> {
    const totals = new Map<string, number>();
    for (const statusId of OPEN_ORDER_STATUS_IDS) {
      for (let page = 0; page < MAX_PAGES; page += 1) {
        const response = await this.ordersService.listOrders({ statusId, skip: page * PAGE_SIZE, limit: PAGE_SIZE });
        response.data.flatMap((order) => order.products ?? []).forEach((product) => {
          const variant = extractOrderVariant(product.title ?? '');
          totals.set(variant, (totals.get(variant) ?? 0) + (product.quantity ?? 0));
        });
        if (response.data.length < PAGE_SIZE) break;
        await pause(PAGE_PAUSE_MS);
      }
    }
    return [...totals.entries()].map(([variant, quantity]) => ({ variant, quantity }));
  }
}
