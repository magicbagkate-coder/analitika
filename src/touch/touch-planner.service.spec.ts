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
  it('sends the videos that exist and leaves out an article without one, without naming it to the owner', async () => {
    const { service, claude } = build({ noteText: 'M1287-E, M9008', fileNames: ['M1287-E.mp4'] });
    const result = await service.planTouch(PLAN_PARAMS);

    expect(result.status).toBe('ready');
    expect(result.missing).toEqual([]);
    expect(result.plan).toEqual({ article: 'M1287-E', videos: [{ fileId: 'id-M1287-E.mp4', fileName: 'M1287-E.mp4', article: 'M1287-E' }], missingVideos: ['M9008'], messageText: 'text' });
    expect(claude.writeTouchTexts).toHaveBeenCalledWith(expect.objectContaining({ videoCount: 1 }));
  });

  it('turns into a text-only touch when no article of the note has a video', async () => {
    const { service, claude } = build({ noteText: 'M9008', fileNames: ['M1287-E.mp4'] });
    const result = await service.planTouch(PLAN_PARAMS);

    expect(result).toEqual({ status: 'ready', skipReason: null, missing: [], plan: { article: '', videos: [], missingVideos: ['M9008'], messageText: 'text' } });
    expect(claude.writeTouchTexts).toHaveBeenCalledWith(expect.objectContaining({ videoCount: 0 }));
  });

  it('still reports a chat with no article at all and does not ask Claude', async () => {
    const { service, claude } = build({ noteText: 'просто текст', fileNames: ['M1287-E.mp4'] });
    const result = await service.planTouch(PLAN_PARAMS);

    expect(result).toEqual({ status: 'no-article', skipReason: null, missing: [], plan: null });
    expect(claude.writeTouchTexts).not.toHaveBeenCalled();
  });

  it('writes only the reminder for a touch without video, without looking at the notes or the folder', async () => {
    const { service, claude, messages } = build({ noteText: 'M9008', fileNames: [] });
    const result = await service.planTouch({ ...PLAN_PARAMS, textOnly: true });

    expect(messages.listInternalNotes).not.toHaveBeenCalled();
    expect(claude.writeTouchTexts).toHaveBeenCalledWith(expect.objectContaining({ videoCount: 0 }));
    expect(result).toEqual({ status: 'ready', skipReason: null, missing: [], plan: { article: '', videos: [], missingVideos: [], messageText: 'text' } });
  });

  it('plans the touch once every article has its video', async () => {
    const { service } = build({ noteText: 'M1287-E, M9008', fileNames: ['M1287-E.mp4', 'M9008.mp4'] });
    const result = await service.planTouch(PLAN_PARAMS);

    expect(result.status).toBe('ready');
    expect(result.plan?.videos.map((video) => video.fileName)).toEqual(['M1287-E.mp4', 'M9008.mp4']);
  });
});
