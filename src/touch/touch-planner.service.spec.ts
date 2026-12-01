import { TouchPlannerService } from './touch-planner.service';

function build(params: { noteText: string; fileNames: string[] }) {
  const messages = { listInternalNotes: jest.fn().mockResolvedValue([{ text: params.noteText }]) };
  const library = { listVideos: jest.fn().mockResolvedValue(params.fileNames.map((fileName) => ({ fileId: `id-${fileName}`, fileName }))) };
  const compressor = { ensureCompressed: jest.fn().mockResolvedValue(undefined) };
  const claude = { writeTouchTexts: jest.fn().mockResolvedValue({ shouldTouch: true, skipReason: '', messageText: 'text' }) };
  const log = { findRecentCorrections: jest.fn().mockResolvedValue([]), findRecentTouchTexts: jest.fn().mockResolvedValue([]) };
  const service = new TouchPlannerService(messages as never, library as never, compressor as never, claude as never, log as never);
  return { service, claude, messages };
}

const PLAN_PARAMS = { chatId: 'c1', clientName: 'Іра', messagesNewestFirst: [] };

describe('TouchPlannerService', () => {
  it('holds the touch back while any article of the note has no video, and does not ask Claude', async () => {
    const { service, claude } = build({ noteText: 'M1287-E, M9008', fileNames: ['M1287-E.mp4'] });
    const result = await service.planTouch(PLAN_PARAMS);

    expect(result).toEqual({ status: 'no-video', skipReason: null, missing: ['M9008'], plan: null });
    expect(claude.writeTouchTexts).not.toHaveBeenCalled();
  });

  it('writes only the reminder for a touch without video, without looking at the notes or the folder', async () => {
    const { service, claude, messages } = build({ noteText: 'M9008', fileNames: [] });
    const result = await service.planTouch({ ...PLAN_PARAMS, textOnly: true });

    expect(messages.listInternalNotes).not.toHaveBeenCalled();
    expect(claude.writeTouchTexts).toHaveBeenCalledWith(expect.objectContaining({ videoCount: 0 }));
    expect(result).toEqual({ status: 'ready', skipReason: null, missing: [], plan: { article: '', videos: [], messageText: 'text' } });
  });

  it('plans the touch once every article has its video', async () => {
    const { service } = build({ noteText: 'M1287-E, M9008', fileNames: ['M1287-E.mp4', 'M9008.mp4'] });
    const result = await service.planTouch(PLAN_PARAMS);

    expect(result.status).toBe('ready');
    expect(result.plan?.videos.map((video) => video.fileName)).toEqual(['M1287-E.mp4', 'M9008.mp4']);
  });
});
