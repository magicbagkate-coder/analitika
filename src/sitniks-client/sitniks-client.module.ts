import { HttpModule } from '@nestjs/axios';
import { Module } from '@nestjs/common';
import { SitniksClientService } from './sitniks-client.service';
import { SitniksEgressService } from './sitniks-egress.service';

@Module({
  imports: [HttpModule],
  providers: [SitniksClientService, SitniksEgressService],
  exports: [SitniksClientService, SitniksEgressService],
})
export class SitniksClientModule {}
