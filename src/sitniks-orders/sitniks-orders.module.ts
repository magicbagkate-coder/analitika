import { Module } from '@nestjs/common';

import { SitniksClientModule } from '../sitniks-client/sitniks-client.module';
import { SitniksOrdersService } from './sitniks-orders.service';

@Module({
  imports: [SitniksClientModule],
  providers: [SitniksOrdersService],
  exports: [SitniksOrdersService],
})
export class SitniksOrdersModule {}
