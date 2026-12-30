import type { RealExchange } from './shop-data.types';

import { describeGoldenAnswers } from './golden-answers';
import { describeSimilarReplies, findGoldenAnswers, findSimilarReplies } from './similar-replies';

const SIMILAR_REPLIES = 6;
const GOLDEN_ANSWERS = 5;

type ClosestAnswers = { found: RealExchange[]; described: string };

/** The ideal answers closest to what she wrote now; the raw manager replies are only a fallback (owner, 2026-12-23). */
export function findClosestAnswers(params: { golden: RealExchange[]; exchanges: RealExchange[]; clientText: string }): ClosestAnswers {
  const { clientText } = params;
  const golden = findGoldenAnswers({ exchanges: params.golden, clientText, limit: GOLDEN_ANSWERS });
  if (golden.length > 0) return { found: golden, described: describeGoldenAnswers(golden) };
  const similar = findSimilarReplies({ exchanges: params.exchanges, clientText, limit: SIMILAR_REPLIES });
  return { found: similar, described: describeSimilarReplies(similar) };
}
