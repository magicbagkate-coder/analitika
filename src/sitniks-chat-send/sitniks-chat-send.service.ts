import { Injectable, Logger } from '@nestjs/common';
import { SitniksClientService } from '../sitniks-client/sitniks-client.service';
import type { SendChatMessageParams, SendChatMessageResult } from './sitniks-chat-send.types';

type SendBody = { text?: string; attachments?: string[] };
type HttpFailure = { response?: { status?: number }; message?: string };

const CLIENT_ERROR_FROM = 400;
const VIDEO_FILE = /\.(mp4|mov|m4v)(\?|$)/i;
/**
 * Instagram needs 7-10+ s to take a video; at ~10 s Sitniks' gateway answers 504 and then delivers the video a second time (2026-12-11:
 * a duplicate in about every other send, our request was sent once). Hanging up after 4 s lets Sitniks finish once: 3 of 3 test sends
 * arrived exactly once. The video is then not confirmed here: the touch sender waits for it in the chat, the greeting does not need to.
 */
const VIDEO_SEND_TIMEOUT_MS = 4000;
const SERVER_ERROR_FROM = 500;

/**
 * Wraps POST /open-api/chats/{chatId}/messages. It never retries and never throws on an HTTP error:
 * the caller gets what is known about delivery and decides, because a blind second send duplicated
 * a video to a real client (2026-11-19).
 */
@Injectable()
export class SitniksChatSendService {
  private readonly logger = new Logger(SitniksChatSendService.name);

  constructor(private readonly sitniksClient: SitniksClientService) {}

  async sendMessage(params: SendChatMessageParams): Promise<SendChatMessageResult> {
    const body: SendBody = { text: params.text, attachments: params.attachments };
    const isVideo = (params.attachments ?? []).some((url) => VIDEO_FILE.test(url));
    try {
      const path = `/open-api/chats/${params.chatId}/messages`;
      if (isVideo) await this.sitniksClient.post<unknown, SendBody>(path, body, { timeoutMs: VIDEO_SEND_TIMEOUT_MS });
      else await this.sitniksClient.post<unknown, SendBody>(path, body);
      return { outcome: 'sent', detail: 'accepted' };
    } catch (error) {
      const failure = error as HttpFailure;
      if (isVideo && failure.response?.status === undefined) return { outcome: 'uncertain', detail: 'video handed over, still being delivered' };
      return this.describeFailure(params.chatId, failure);
    }
  }

  private describeFailure(chatId: string, failure: HttpFailure): SendChatMessageResult {
    const status = failure.response?.status;
    this.logger.warn(`Sending to chat ${chatId} failed: ${status ?? 'no response'} ${failure.message ?? ''}`);
    const isRefused = status !== undefined && status >= CLIENT_ERROR_FROM && status < SERVER_ERROR_FROM;
    return { outcome: isRefused ? 'rejected' : 'uncertain', detail: `${status ?? 'no response'}` };
  }
}
