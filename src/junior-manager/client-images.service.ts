import { Injectable, Logger } from '@nestjs/common';

import type { ClientImage } from '../claude/claude-junior-manager.service';
import type { ChatMessage } from '../sitniks-chat-messages/sitniks-chat-messages.types';

import { sniffImageType } from './sniff-image-type';

const MAX_CLIENT_IMAGES = 2;
const MAX_IMAGE_BYTES = 4 * 1024 * 1024;
const IMAGE_TIMEOUT_MS = 15_000;

/** The client's newest photos, fetched by the server itself; one that fails is skipped, not fatal. */
@Injectable()
export class ClientImagesService {
  private readonly logger = new Logger(ClientImagesService.name);

  async download(clientMessages: ChatMessage[]): Promise<ClientImage[]> {
    const urls = clientMessages.filter((message) => message.messageType === 'image' && message.attachmentUrl).map((message) => message.attachmentUrl as string).slice(-MAX_CLIENT_IMAGES);
    const images = await Promise.all(urls.map((url) => this.downloadImage(url)));
    return images.filter((image): image is ClientImage => image !== null);
  }

  private async downloadImage(url: string): Promise<ClientImage | null> {
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(IMAGE_TIMEOUT_MS) });
      const bytes = Buffer.from(await response.arrayBuffer());
      const mediaType = sniffImageType(bytes);
      if (!response.ok || !mediaType || bytes.length > MAX_IMAGE_BYTES) return null;
      return { mediaType, data: bytes.toString('base64') };
    } catch (error) {
      this.logger.warn(`Could not download a client photo: ${(error as Error).message}`);
      return null;
    }
  }
}
