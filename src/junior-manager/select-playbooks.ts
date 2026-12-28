import type { Playbook, RealExchange } from './shop-data.types';

const PLAYBOOKS_PER_TURN = 3;

/** Not all 22 situations every turn (80% of the prompt): the few the closest real exchanges belong to, first_reply when nothing is close. */
export function selectPlaybooks(params: { similar: RealExchange[]; playbooks: Playbook[] }): Playbook[] {
  const counts = new Map<string, number>();
  params.similar.forEach((exchange) => counts.set(exchange.situation, (counts.get(exchange.situation) ?? 0) + 1));
  const wanted = [...counts.entries()].sort((first, second) => second[1] - first[1]).slice(0, PLAYBOOKS_PER_TURN).map(([situation]) => situation);
  const chosen = params.playbooks.filter((playbook) => wanted.includes(playbook.situation));
  return chosen.length > 0 ? chosen : params.playbooks.filter((playbook) => playbook.situation === 'first_reply');
}
