import { Injectable, Logger } from '@nestjs/common';

import type { Identification, IdentifyParams } from '../claude/identify-task';

import { ClaudeModelIdentifierService } from '../claude/claude-model-identifier.service';
import { AppConfigService } from '../config/app-config.service';
import { GeminiModelIdentifierService } from '../gemini/gemini-model-identifier.service';
import { PictureSearchService } from './picture-search.service';
import { TwinCheckService } from './twin-check.service';

/**
 * Picks who recognises the bag on a client's screenshot (RECOGNITION_PROVIDER). Gemini first when chosen (owner,
 * 2026-12-14: half the price at the same accuracy); if Gemini fails (network, quota, a bad answer), Claude Opus
 * recognises instead, so the client never waits on a broken call.
 */
@Injectable()
export class ModelRecognitionService {
  private readonly logger = new Logger(ModelRecognitionService.name);

  constructor(
    private readonly appConfig: AppConfigService,
    private readonly claude: ClaudeModelIdentifierService,
    private readonly gemini: GeminiModelIdentifierService,
    private readonly pictureSearch: PictureSearchService,
    private readonly twinCheck: TwinCheckService,
  ) {}

  async identify(request: IdentifyParams): Promise<Identification> {
    const params = { ...request, pictureCandidates: await this.pictureSearch.findCandidates(request.clientImages) };
    return this.twinCheck.confirm({ found: await this.recognise(params), clientImages: request.clientImages });
  }

  private async recognise(params: IdentifyParams): Promise<Identification> {
    if (this.appConfig.getRecognitionProvider() !== 'gemini') return this.claude.identify(params);
    try {
      return await this.gemini.identify(params);
    } catch (error) {
      this.logger.warn(`Gemini recognition failed, Claude recognises instead: ${(error as Error).message}`);
      return this.claude.identify(params);
    }
  }
}
