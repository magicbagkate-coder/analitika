import { Module } from '@nestjs/common';

import { MistralJuniorManagerService } from './mistral-junior-manager.service';

/** Mistral's EU API, used to write Alina's replies with DeepSeek V4.1 Flash (owner, 2026-12-14). */
@Module({
  providers: [MistralJuniorManagerService],
  exports: [MistralJuniorManagerService],
})
export class MistralModule {}
