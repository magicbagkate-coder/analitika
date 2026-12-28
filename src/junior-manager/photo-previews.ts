import type { PhotoPreview } from '../claude/junior-goods-tools';
import type { Product } from './shop-data.types';
import type { ShopKnowledgeService } from './shop-knowledge.service';

type PreviewKnowledge = Pick<ShopKnowledgeService, 'findProduct' | 'previewUrl' | 'readArrivalPhoto'>;

/** For a model with no catalogue photo: its arrival photos, shown to the recognising model only. */
function arrivalPreviews(knowledge: PreviewKnowledge, product: Product): PhotoPreview[] {
  return (product.recognitionFiles ?? []).flatMap((file): PhotoPreview[] => {
    const bytes = knowledge.readArrivalPhoto(file);
    return bytes ? [{ source: { type: 'base64', media_type: 'image/jpeg', data: bytes.toString('base64') }, reference: true }] : [];
  });
}

/** Catalogue photos with their tags, so Alina can ask for a colour or an open bag. */
export function buildPhotoPreviews(knowledge: PreviewKnowledge, article: string): PhotoPreview[] {
  const product = knowledge.findProduct(article);
  if (!product) return [];
  if (product.photoIds.length === 0) return arrivalPreviews(knowledge, product);
  return product.photoIds.map((id, index) => {
    const tag = product.photoTags?.[index];
    return { source: { type: 'url' as const, url: knowledge.previewUrl(id) }, colour: tag?.colour, view: tag?.view, sameModel: tag?.sameModel };
  });
}
