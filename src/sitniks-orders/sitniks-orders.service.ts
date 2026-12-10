import { Injectable } from '@nestjs/common';

import type { ListOrdersResponse } from './sitniks-orders.types';

import { SitniksClientService } from '../sitniks-client/sitniks-client.service';

/** Wraps GET /open-api/orders — reading orders of one status, page by page, nothing else. */
@Injectable()
export class SitniksOrdersService {
  constructor(private readonly sitniksClient: SitniksClientService) {}

  async listOrders(params: { statusId: number; skip: number; limit: number }): Promise<ListOrdersResponse> {
    return this.sitniksClient.get<ListOrdersResponse>('/open-api/orders', { statusIds: String(params.statusId), skip: params.skip, limit: params.limit });
  }
}
