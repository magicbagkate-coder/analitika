import { Module } from '@nestjs/common';

import { GeminiJuniorManagerService } from './gemini-junior-manager.service';
import { GeminiModelIdentifierService } from './gemini-model-identifier.service';

/** Google Gemini (owner, 2026-12-14): recognises the bag on a client's screenshot and writes Alina's replies. */
@Module({
  providers: [GeminiModelIdentifierService, GeminiJuniorManagerService],
  exports: [GeminiModelIdentifierService, GeminiJuniorManagerService],
})
export class GeminiModule {}
