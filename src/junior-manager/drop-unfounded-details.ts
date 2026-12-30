import type { Product } from './shop-data.types';

const POCKET_ZIP = /(?:кишен|карм|відділенн)[а-яіїєґ]*(?:\s+[а-яіїєґ]+){0,2}\s+на\s+(?:блискавц|блискавк|молн)[а-яіїєґ]*/giu;
const ZIP = /блискавк|блискавц|молн/i;
/** How the bag itself closes; «кишеня на блискавці» is another thing and stays. */
const CLOSES_BY_ZIP = /(?<!(?:^|\s)не)(?<!(?:кишен|карман|відділенн)[а-яіїєґ]*(?:\s+[а-яіїєґ]+)?),?\s+(?:(?:що|яка|який)\s+)?(?:(?:закривається|застібається)\s+)?на\s+блискавк?ц?[іиу](?![а-яіїєґ])/giu;
const METAL_PART = 'фурнітур|детал|застібк|замк|замоч|замок|клямк|пряжк|кільц|карабін|елемент|акцент|логотип';
const GOLD = new RegExp(`золот(?:ист|ав)?(ими|ого|ому|ий|им|их|ою|ій|а|е|і|у)(?=\\s+(?:${METAL_PART}))`, 'giu');
const SILVER = new RegExp(`сріб(?:ляст|н)(ими|ого|ому|ий|им|их|ою|ій|а|е|і|у)(?=\\s+(?:${METAL_PART}))`, 'giu');
const CHAIN_FORMS: [RegExp, string][] = [[/(?<!не )ланцюжком/giu, 'ремінцем'], [/(?<!не на )ланцюжку/giu, 'ремінці'], [/(?<!без )ланцюжка/giu, 'ремінця'], [/(?<!не )ланцюжок/giu, 'ремінець']];

/**
 * Takes out of a suggestion what the bag's card does not say: a clutch with a silvery clasp was called «на блискавці, золотисті деталі»
 * because its card mentions the zip of the back pocket (owner's test, 2026-12-30). Without a description there is nothing to check by.
 */
export function dropUnfoundedDetails(params: { text: string; product: Product | null }): string {
  const { product } = params;
  if (!product?.look) return params.text;
  const facts = [...product.names, product.look, product.features ?? '', product.size ?? ''].join(' ');
  const hasZip = ZIP.test(facts.replace(POCKET_ZIP, ''));
  const hasChain = /ланцюж/i.test(facts.replace(/не ланцюж[а-яіїєґ]*/gi, ''));
  const zipped = hasZip ? params.text : params.text.replace(CLOSES_BY_ZIP, '');
  const golden = /золот|(?:^|\s)зол(?:\s|\.)/i.test(facts) ? zipped : zipped.replace(GOLD, 'металев$1');
  const silver = /сріб/i.test(facts) ? golden : golden.replace(SILVER, 'металев$1');
  const neutral = silver.replace(/(?<=\s)зі (?=металев)/giu, 'з ');
  return hasChain ? neutral : CHAIN_FORMS.reduce((text, [chain, strap]) => text.replace(chain, strap), neutral);
}
