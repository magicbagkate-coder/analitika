import { Module } from '@nestjs/common';

import { OneCDocumentsClient } from './onec-documents.client';
import { OneCPurchaseCostsService } from './onec-purchase-costs.service';

/** 1С sales, returns and receipt invoices for the director's margin block (2026-12-21). */
@Module({
  providers: [OneCDocumentsClient, OneCPurchaseCostsService],
  exports: [OneCDocumentsClient, OneCPurchaseCostsService],
})
export class OneCSalesModule {}
