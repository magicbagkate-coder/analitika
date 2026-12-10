import { Module } from '@nestjs/common';
import { ClaudeJuniorManagerService } from './claude-junior-manager.service';
import { ClaudeManagerSummaryService } from './claude-manager-summary.service';
import { ClaudeModelIdentifierService } from './claude-model-identifier.service';
import { ClaudePhotoExpertService } from './claude-photo-expert.service';
import { ClaudeTouchService } from './claude-touch.service';
import { ClaudeMistakesVerifierService } from './claude-mistakes-verifier.service';
import { ClaudeShiftProblemsService } from './claude-shift-problems.service';
import { ClaudeSuccessService } from './claude-success.service';
import { ClaudeSynthesisService } from './claude-synthesis.service';
import { ClaudeTrashStoriesService } from './claude-trash-stories.service';
import { ClaudeTrendsService } from './claude-trends.service';
import { ClaudeService } from './claude.service';

@Module({
  providers: [ClaudeService, ClaudeMistakesVerifierService, ClaudeSynthesisService, ClaudeSuccessService, ClaudeTrendsService, ClaudeManagerSummaryService, ClaudeShiftProblemsService, ClaudeTrashStoriesService, ClaudeTouchService, ClaudeJuniorManagerService, ClaudePhotoExpertService, ClaudeModelIdentifierService],
  exports: [ClaudeService, ClaudeSynthesisService, ClaudeSuccessService, ClaudeTrendsService, ClaudeManagerSummaryService, ClaudeShiftProblemsService, ClaudeTrashStoriesService, ClaudeTouchService, ClaudeJuniorManagerService, ClaudePhotoExpertService, ClaudeModelIdentifierService],
})
export class ClaudeModule {}
