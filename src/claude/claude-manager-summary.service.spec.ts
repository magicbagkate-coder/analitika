import type { ManagerRunNotes } from './claude-manager-summary.service';

import { ClaudeManagerSummaryService } from './claude-manager-summary.service';

const manager = (managerName: string): ManagerRunNotes => ({ managerName, entries: [{ chatId: 'c', source: 'product_selection', score: 4, note: 'n' }] });
const described = (managerName: string): unknown => ({ managerName, score: 4, recurringIssues: [] });
const answer = (characteristics: unknown): unknown => ({ content: [{ type: 'tool_use', input: { characteristics } }], stop_reason: 'tool_use' });
/** The real answer of the night report of 2026-12-29. */
const BROKEN = '{"characteristics":[\n{"managerName":"A","score":5,"recurringIssues":[],"},"":null}\n]}';

function createService(create: jest.Mock): ClaudeManagerSummaryService {
  const service = new ClaudeManagerSummaryService({ getAnthropicApiKey: () => 'test-key', getAnthropicModel: () => 'model' } as never);
  Object.assign(service, { client: { messages: { create } }, logger: { warn: jest.fn() } });
  return service;
}

const namesOf = async (create: jest.Mock): Promise<string[]> => (await createService(create).synthesizeCharacteristics([manager('A'), manager('B')])).map((item) => item.managerName);

describe('ClaudeManagerSummaryService.synthesizeCharacteristics', () => {
  it('asks again when the answer cannot be read', async () => {
    const create = jest.fn().mockResolvedValueOnce(answer(BROKEN)).mockResolvedValueOnce(answer([described('A'), described('B')]));
    expect(await namesOf(create)).toEqual(['A', 'B']);
    expect(create).toHaveBeenCalledTimes(2);
  });

  it('asks only about the managers left out', async () => {
    const create = jest.fn().mockResolvedValueOnce(answer([described('A')])).mockResolvedValueOnce(answer([described('A'), described('B')]));
    expect(await namesOf(create)).toEqual(['A', 'B']);
    expect(JSON.stringify(create.mock.calls[1])).not.toContain('### A');
  });

  it('keeps what it has when a later call fails, and stops after three', async () => {
    const create = jest.fn().mockResolvedValueOnce(answer([described('A')])).mockRejectedValue(new Error('timeout'));
    expect(await namesOf(create)).toEqual(['A']);
    expect(create).toHaveBeenCalledTimes(3);
  });

  it('makes one call when everything came at once', async () => {
    const create = jest.fn().mockResolvedValue(answer([described('A'), described('B')]));
    expect(await namesOf(create)).toEqual(['A', 'B']);
    expect(create).toHaveBeenCalledTimes(1);
  });
});
