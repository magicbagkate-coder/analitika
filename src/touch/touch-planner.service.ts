import { Injectable } from '@nestjs/common';
import { ClaudeTouchService } from '../claude/claude-touch.service';
import { SitniksChatMessagesService } from '../sitniks-chat-messages/sitniks-chat-messages.service';
import { pickTouchVideos } from '../touch-articles/pick-touch-videos';
import { TouchLogService } from '../touch-log/touch-log.service';
import { TouchVideoCompressorService } from '../touch-video-library/touch-video-compressor.service';
import { TouchVideoLibraryService } from '../touch-video-library/touch-video-library.service';
import { NOTES_TO_READ } from './touch.constants';
import type { ChatMessage } from '../sitniks-chat-messages/sitniks-chat-messages.types';
import type { PlannedVideo, TouchPlan } from '../touch-log/touch-log.types';

/** How many of the owner's latest corrections the writer sees. */
const RECENT_CORRECTIONS = 10;
/** How many of the touches already sent the writer sees, to word the next one differently. */
const RECENT_SENT_TEXTS = 12;

export type TouchPlanResult = {
  status: 'ready' | 'no-article' | 'no-video' | 'skip';
  /** Why the dialog says no touch (Russian, for the owner) when the status is 'skip'. */
  skipReason: string | null;
  /** Articles the manager wrote that have no video — on a "ready" plan they are the ones left out. */
  missing: string[];
  plan: TouchPlan | null;
};

export type PlanTouchParams = {
  chatId: string;
  clientName: string;
  messagesNewestFirst: ChatMessage[];
  forceTouch?: boolean;
  /** The owner chose a touch without video: no article is looked up, only the reminder text is written. */
  textOnly?: boolean;
};

/**
 * Turns a chat that is due for a touch into what would be sent: the articles from the chat's internal notes (one
 * video each), and the one message Claude writes from the conversation. Claude is asked last, so a chat with no
 * article or no video costs nothing.
 */
@Injectable()
export class TouchPlannerService {
  constructor(
    private readonly sitniksChatMessagesService: SitniksChatMessagesService,
    private readonly touchVideoLibraryService: TouchVideoLibraryService,
    private readonly touchVideoCompressorService: TouchVideoCompressorService,
    private readonly claudeTouchService: ClaudeTouchService,
    private readonly touchLogService: TouchLogService,
  ) {}

  async planTouch(params: PlanTouchParams): Promise<TouchPlanResult> {
    if (params.textOnly) return this.finishPlan({ params, article: '', videos: [], missing: [] });
    const notes = await this.sitniksChatMessagesService.listInternalNotes({ chatId: params.chatId, limit: NOTES_TO_READ });
    const library = await this.touchVideoLibraryService.listVideos();
    const pick = pickTouchVideos({ noteTexts: notes.map((note) => note.text), fileNames: library.map((file) => file.fileName) });
    // One missing video holds the whole touch back: the client gets all the videos at once (owner, 2026-12-01).
    if (pick.status === 'found' && pick.missing.length > 0) return { status: 'no-video', skipReason: null, missing: pick.missing, plan: null };
    if (pick.status !== 'found') return { status: pick.status, skipReason: null, missing: pick.missing, plan: null };

    const videos = pick.found.flatMap((item): PlannedVideo[] => {
      const file = library.find((candidate) => candidate.fileName === item.fileName);
      return file ? [{ fileId: file.fileId, fileName: file.fileName, article: item.article }] : [];
    });
    return this.finishPlan({ params, article: pick.found.map((item) => item.article).join(', '), videos, missing: pick.missing });
  }

  /** The text is written last. A touch without video has an empty article and no videos, which is how the sender tells it from a lost plan. */
  private async finishPlan(params: { params: PlanTouchParams; article: string; videos: PlannedVideo[]; missing: string[] }): Promise<TouchPlanResult> {
    const { videos, missing, article } = params;
    const examples = await this.touchLogService.findRecentCorrections(RECENT_CORRECTIONS);
    const recentTexts = await this.touchLogService.findRecentTouchTexts(RECENT_SENT_TEXTS);
    // Claude reads the dialog first: a chat where the client has said no costs no compression and no video.
    const { clientName, messagesNewestFirst, forceTouch } = params.params;
    const decision = await this.claudeTouchService.writeTouchTexts({ clientName, messagesNewestFirst, videoCount: videos.length, forceTouch, examples, recentTexts });
    if (!decision.shouldTouch) return { status: 'skip', skipReason: decision.skipReason, missing: [], plan: null };

    // The light copies are made now if the background round has not got to them yet; a failed one is sent as the original.
    for (const video of videos) await this.touchVideoCompressorService.ensureCompressed(video.fileId);
    return { status: 'ready', skipReason: null, missing, plan: { article, videos, messageText: decision.messageText } };
  }
}
