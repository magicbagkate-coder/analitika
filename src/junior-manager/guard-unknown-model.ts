import type { JuniorReply } from '../claude/junior-reply-shared';

import { normalizeArticle } from '../touch-articles/normalize-article';

export type GuardedReply = { reply: JuniorReply; stripped: boolean };

/**
 * The code-level guard against a made-up bag (owner, 2026-12-14, blind test: a model with no card sent photos of
 * someone else's backpack). While the chat has no known model and no recognised one, a reply may not send photos or
 * fix a model — unless the client herself wrote that article. The text is kept; the rules ask it not to name a model.
 */
export function guardUnknownModel(params: { reply: JuniorReply; modelKnown: boolean; clientText: string }): GuardedReply {
  const { reply, modelKnown } = params;
  if (modelKnown) return { reply, stripped: false };
  const written = normalizeArticle(params.clientText);
  const named = (key: string): boolean => key.length > 0 && normalizeArticle(key).length >= 3 && written.includes(normalizeArticle(key));
  const keepPhotos = named(reply.photosArticle);
  const keepModel = named(reply.modelKey);
  const stripped = (reply.photosArticle !== '' && !keepPhotos) || (reply.modelKey !== '' && !keepModel);
  return {
    reply: { ...reply, photosArticle: keepPhotos ? reply.photosArticle : '', photoNumbers: keepPhotos ? reply.photoNumbers : [], modelKey: keepModel ? reply.modelKey : '' },
    stripped,
  };
}
