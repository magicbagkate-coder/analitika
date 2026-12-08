export type ListChatMessagesParams = {
  chatId: string;
  skip?: number;
  limit?: number;
  isComment?: boolean;
};

/** One message. Confirmed against Sitniks' `ChatMessageOpenApiEntity` schema. */
export type ChatMessage = {
  id: string;
  sentBy: string;
  managerName?: string;
  text: string;
  createdAt: string;
  /** Whether the CLIENT has opened/viewed this message yet — confirmed against a live response. */
  isViewedByUser: boolean;
  /** "text", "image" or "video" seen live — photo/video messages arrive with an empty `text`. */
  messageType?: string;
  /** The link a media message was sent from: our own Drive link for the shop's record, a Facebook/Instagram CDN link for the copy the channel echoes back. */
  attachmentUrl?: string;
  /** "standard" (visible to the client) or "internal_note" (staff-only, never sent to the client); absent on some old messages. */
  messageScope?: string;
  /** True when the client (or manager) deleted the message in the channel; Sitniks added it to the API in Dec 2026. */
  isDeleted?: boolean;
};

export type ListChatMessagesResponse = {
  data: ChatMessage[];
  /** Messages on the page before filtering; paging must compare this, not `data.length`, against the limit. */
  fetchedCount?: number;
};
