type SentPhoto = { photo: string; url: string };

const MAX_REMEMBERED_OFFERS = 6;

const bagOf = (photo: string): string => photo.split('#')[0];

/** What each chat has already been shown. Lost on restart. */
export class ShownBags {
  /** Photos already sent in each chat ("M1103#2"): the same photo went out four times in one test dialog (owner, 2026-12-14). */
  private readonly photos = new Map<string, SentPhoto[]>();
  /** Keys of the bags suggested in each chat, the newest last: «а замшева?» is about one of them. */
  private readonly offered = new Map<string, string[]>();
  /** The last bags shown, in their order: «друга гарна» was taken for the second card, not for the second bag (rehearsal, 2026-12-30). */
  private readonly lastShown = new Map<string, string[]>();

  reset(chatId: string): void {
    this.photos.delete(chatId);
    this.offered.delete(chatId);
    this.lastShown.delete(chatId);
  }

  offeredKeys(chatId: string): string[] {
    return this.offered.get(chatId) ?? [];
  }

  inOrder(chatId: string): string[] {
    return this.lastShown.get(chatId) ?? [];
  }

  sentPhotos(chatId: string): string[] {
    return (this.photos.get(chatId) ?? []).map((sent) => sent.photo);
  }

  isSent(chatId: string, photo: string): boolean {
    return this.sentPhotos(chatId).includes(photo);
  }

  rememberPhotos(chatId: string, sent: SentPhoto[]): void {
    // Several photos of one bag: «друга» may now be the second colour.
    if (sent.length > 1) this.lastShown.delete(chatId);
    this.photos.set(chatId, [...(this.photos.get(chatId) ?? []), ...sent]);
  }

  rememberOffers(chatId: string, keys: string[]): void {
    const earlier = this.offeredKeys(chatId).filter((key) => !keys.includes(key));
    if (keys.length > 1) this.lastShown.set(chatId, keys);
    this.offered.set(chatId, [...earlier, ...keys].slice(-MAX_REMEMBERED_OFFERS));
  }

  /** She wrote while the bags were going out and the rest was held back: a bag she has not seen may be shown later. */
  forgetUnsent(chatId: string, urls: string[]): void {
    const all = this.photos.get(chatId) ?? [];
    const unseen = all.filter((sent) => urls.includes(sent.url)).map((sent) => bagOf(sent.photo));
    const kept = all.filter((sent) => !urls.includes(sent.url));
    const isSeen = (key: string): boolean => !unseen.includes(key) || kept.some((sent) => bagOf(sent.photo) === key);
    this.photos.set(chatId, kept);
    this.offered.set(chatId, this.offeredKeys(chatId).filter(isSeen));
    this.lastShown.set(chatId, this.inOrder(chatId).filter(isSeen));
  }
}
