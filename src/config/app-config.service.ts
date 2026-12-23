import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { join } from 'node:path';

import { formatKyivDateKey } from '../kyiv-time';
import { TEST_STATUS, TOUCH_WINDOW_END_HOUR, TOUCH_WINDOW_START_HOUR } from '../touch/touch.constants';

/** Typed access to environment variables used across the app. */
@Injectable()
export class AppConfigService {
  constructor(private readonly configService: ConfigService) {}

  getPort(): number {
    return Number(this.configService.get<string>('PORT', '3000'));
  }

  getSitniksApiUrl(): string {
    return this.requireEnv('SITNIKS_API_URL');
  }

  getSitniksApiKey(): string {
    return this.requireEnv('SITNIKS_API_KEY');
  }

  getAnthropicApiKey(): string {
    return this.requireEnv('ANTHROPIC_API_KEY');
  }

  getAnthropicModel(): string {
    return this.configService.get<string>('ANTHROPIC_MODEL', 'claude-sonnet-5');
  }

  getTelegramBotToken(): string {
    return this.requireEnv('TELEGRAM_BOT_TOKEN');
  }

  getTelegramChatId(): string {
    return this.requireEnv('TELEGRAM_CHAT_ID');
  }

  /** The owner's private chat with the bot; falls back to the group so an error is never lost if it is unset. */
  getTelegramOwnerChatId(): string {
    return this.configService.get<string>('TELEGRAM_OWNER_CHAT_ID') || this.getTelegramChatId();
  }

  /**
   * "off" (default): the touch bot does nothing at all. "dry-run": it reads chats and only describes to the
   * owner what it WOULD do. "live": it really sends and closes chats. Owner's rule (2026-11-20): nothing goes
   * to clients until she says «начали», so any other value than "live" or "dry-run" means "off".
   */
  getTouchMode(): 'off' | 'dry-run' | 'live' {
    const mode = this.configService.get<string>('TOUCH_MODE');
    return mode === 'live' || mode === 'dry-run' ? mode : 'off';
  }

  /**
   * The statuses the touch bot works in, comma-separated; set to the test status to try it without touching real clients.
   * TOUCH_REAL_STATUSES_UNTIL (a Kyiv date, "2026-12-04") ends a trial by itself: after that day only the test status is left
   * (owner, 2026-12-02: automatic touches on the 3rd and 4th only).
   */
  getTouchTargetStatuses(now: Date = new Date()): string[] {
    const value = this.configService.get<string>('TOUCH_TARGET_STATUS') || 'Вибір товару';
    const statuses = value.split(',').map((status) => status.trim()).filter((status) => status.length > 0);
    const until = this.configService.get<string>('TOUCH_REAL_STATUSES_UNTIL');
    if (!until || formatKyivDateKey(now) <= until) return statuses;
    return statuses.filter((status) => status === TEST_STATUS);
  }

  /** Every touch in a real status waits for the owner's button until she says «начали» (owner, 2026-11-27): TOUCH_APPROVAL_REQUIRED=false then. */
  getTouchApprovalRequired(): boolean {
    return this.configService.get<string>('TOUCH_APPROVAL_REQUIRED') !== 'false';
  }

  getTouchClosedStatus(): string {
    return this.configService.get<string>('TOUCH_CLOSED_STATUS') || 'Завершено';
  }

  /** Kyiv hours the touches go out in; 09:00–23:00 unless .env says otherwise (owner, 2026-12-02: first shift only, 08:00–16:00). */
  getTouchWindow(): { startHour: number; endHour: number } {
    return {
      startHour: Number(this.configService.get<string>('TOUCH_WINDOW_START_HOUR') || TOUCH_WINDOW_START_HOUR),
      endHour: Number(this.configService.get<string>('TOUCH_WINDOW_END_HOUR') || TOUCH_WINDOW_END_HOUR),
    };
  }

  /** Minutes to wait after the bot first sees the client read a message (60 for real work, 1-2 for a test). */
  getTouchWaitMinutes(): number {
    return Number(this.configService.get<string>('TOUCH_WAIT_MINUTES', '60'));
  }

  /** Where Sitniks can reach this server from outside, e.g. http://116.204.153.123:3000 — without it videos are sent uncompressed from Drive. */
  getTouchVideoPublicUrl(): string | null {
    const url = this.configService.get<string>('TOUCH_VIDEO_PUBLIC_URL');
    return url ? url.replace(/\/+$/, '') : null;
  }

  getTouchVideoDir(): string {
    return this.configService.get<string>('TOUCH_VIDEO_DIR') || join(process.cwd(), 'touch-videos');
  }

  getTouchVideoFolderId(): string | null {
    return this.configService.get<string>('TOUCH_VIDEO_FOLDER_ID') || null;
  }

  /** The agent's everyday model; the strongest one is kept for recognising the bag (owner, 2026-12-10: «не так, чтобы мы обанкротились»). */
  getJuniorManagerModel(): string {
    return this.configService.get<string>('JUNIOR_MANAGER_MODEL') || this.getAnthropicModel();
  }

  /** The stronger model that re-checks photos when the agent is unsure (owner, 2026-12-10). */
  getAnthropicExpertModel(): string {
    return this.configService.get<string>('ANTHROPIC_EXPERT_MODEL') || 'claude-opus-5-5';
  }

  /** Who recognises the bag on a client's screenshot: "gemini" (owner, 2026-12-14) or Claude, the default and the fallback. */
  getRecognitionProvider(): 'gemini' | 'claude' {
    return this.configService.get<string>('RECOGNITION_PROVIDER') === 'gemini' ? 'gemini' : 'claude';
  }

  getGeminiApiKey(): string | null {
    return this.configService.get<string>('GEMINI_API_KEY') || null;
  }

  /** Gemini 4 Hydrogen won the 2026-12-14 screenshot test (40 of 43, no wrong sure answer, half Opus's price). */
  getGeminiRecognitionModel(): string {
    return this.configService.get<string>('GEMINI_RECOGNITION_MODEL') || 'gemini-4-hydrogen';
  }

  /** Who writes Alina's replies: "gemini" (owner, 2026-12-14, after the blind test) or Claude, the default and the fallback. */
  getJuniorReplyProvider(): 'gemini' | 'mistral' | 'claude' {
    const provider = this.configService.get<string>('JUNIOR_REPLY_PROVIDER');
    return provider === 'gemini' || provider === 'mistral' ? provider : 'claude';
  }

  getMistralApiKey(): string | null {
    return this.configService.get<string>('MISTRAL_API_KEY') || null;
  }

  /** DeepSeek V4.1 Flash on Mistral's EU servers: first place in the owner's blind test (2026-12-14). */
  getMistralReplyModel(): string {
    return this.configService.get<string>('MISTRAL_REPLY_MODEL') || 'deepseek-v4-1-flash-1017';
  }

  /** Gemini Flash-Lite ranked above Claude in the owner's blind test of 23 real situations (2026-12-14). */
  getGeminiReplyModel(): string {
    return this.configService.get<string>('GEMINI_REPLY_MODEL') || 'gemini-3.5-flash-lite';
  }

  /** The junior-manager agent (owner, 2026-12-10): "off" unless JUNIOR_MANAGER_MODE is "dry-run" (owner sees drafts) or "live". */
  getJuniorManagerMode(): 'off' | 'dry-run' | 'live' {
    const mode = this.configService.get<string>('JUNIOR_MANAGER_MODE');
    return mode === 'live' || mode === 'dry-run' ? mode : 'off';
  }

  /** Statuses the agent answers in, comma-separated; the test status until the owner moves it to real clients. */
  getJuniorManagerStatuses(): string[] {
    const value = this.configService.get<string>('JUNIOR_MANAGER_STATUSES') || 'ТЕСТ КАТЯ';
    return value.split(',').map((status) => status.trim()).filter((status) => status.length > 0);
  }

  /** How long Alina's greeting counts (minutes); the test status uses a short one, so every new test request is greeted (owner, 2026-12-10). */
  getJuniorGreetingFreshMinutes(fallback: number): number {
    const value = Number(this.configService.get<string>('JUNIOR_GREETING_FRESH_MINUTES'));
    return Number.isFinite(value) && value > 0 ? value : fallback;
  }

  /** Test status only (owner, 2026-12-10): a new test request clears Alina's own handoff tags, so the same chat can be tested again. */
  getJuniorResetTagsOnNewConversation(): boolean {
    return this.configService.get<string>('JUNIOR_RESET_TAGS_ON_NEW_CONVERSATION') === 'true';
  }

  /** SHA-256 (hex) of the token the MCP service accepts (2026-12-15); null = the MCP endpoint is closed. Only the hash is stored on the server. */
  getMcpTokenSha256(): string | null {
    const value = this.configService.get<string>('MCP_TOKEN_SHA256')?.trim().toLowerCase();
    return value && /^[0-9a-f]{64}$/.test(value) ? value : null;
  }

  /** The public HTTPS origin the MCP and OAuth addresses are announced under (2026-12-15). */
  getMcpPublicBaseUrl(): string {
    return this.configService.get<string>('MCP_PUBLIC_BASE_URL') || 'https://trendmagic.duckdns.org';
  }

  /** The owner's ChatGPT login password as an scrypt record (set_mcp_password.sh); null = OAuth login is closed. */
  getMcpOAuthPasswordHash(): string | null {
    const value = this.configService.get<string>('MCP_OAUTH_PASSWORD_HASH')?.trim();
    return value && value.startsWith('scrypt:') ? value : null;
  }

  /** The own password of a shared dashboard page (set_page_password.sh, 2026-12-23); null = only the director's password opens it. */
  getDashboardPasswordHash(page: 'goods' | 'sales'): string | null {
    const value = this.configService.get<string>(page === 'goods' ? 'DASHBOARD_GOODS_PASSWORD_HASH' : 'DASHBOARD_SALES_PASSWORD_HASH')?.trim();
    return value && value.startsWith('scrypt:') ? value : null;
  }

  /** The read-only 1С stock service (2026-12-11): null until all three ONEC_STOCK_* values are in .env, then the agent falls back to the xlsx files. */
  getOneCStockConfig(): { url: string; user: string; password: string } | null {
    const url = this.configService.get<string>('ONEC_STOCK_URL');
    const user = this.configService.get<string>('ONEC_STOCK_USER');
    const password = this.configService.get<string>('ONEC_STOCK_PASSWORD');
    return url && user && password ? { url, user, password } : null;
  }

  /**
   * How the greeting's video card goes out (owner, 2026-12-11: Sitniks answers 504 and delivers an uploaded video twice, about every other time):
   * JUNIOR_VIDEO_CARD=off sends none, JUNIOR_VIDEO_CARD_LINK=<reel url> sends that link as a text (no upload), otherwise the video file.
   */
  getJuniorVideoCard(): { mode: 'video' | 'link' | 'off'; link: string } {
    const link = this.configService.get<string>('JUNIOR_VIDEO_CARD_LINK') || '';
    if (this.configService.get<string>('JUNIOR_VIDEO_CARD') === 'off') return { mode: 'off', link };
    return { mode: link ? 'link' : 'video', link };
  }

  /** CSV export link of the owner's «продажи по скидкам» sheet (shared by link); unset = the sheet is not used. */
  getDiscountSheetCsvUrl(): string | null {
    return this.configService.get<string>('DISCOUNT_SHEET_CSV_URL') || null;
  }

  /** Stock, photo index, sizes, prices and the dialog library, mounted read-only from /home/cloud/bot-data. */
  getBotDataDir(): string {
    return this.configService.get<string>('BOT_DATA_DIR') || '/app/bot-data';
  }

  /** Optional: without both Google settings the spreadsheet export is simply switched off. */
  getGoogleSheetsId(): string | null {
    return this.configService.get<string>('GOOGLE_SHEETS_ID') || null;
  }

  getGoogleKeyFile(): string | null {
    return this.configService.get<string>('GOOGLE_SERVICE_ACCOUNT_KEY_FILE') || null;
  }

  getPostgresHost(): string {
    return this.configService.get<string>('POSTGRES_HOST', 'postgres');
  }

  getPostgresPort(): number {
    return Number(this.configService.get<string>('POSTGRES_PORT', '5432'));
  }

  getPostgresUser(): string {
    return this.requireEnv('POSTGRES_USER');
  }

  getPostgresPassword(): string {
    return this.requireEnv('POSTGRES_PASSWORD');
  }

  getPostgresDatabase(): string {
    return this.requireEnv('POSTGRES_DB');
  }

  private requireEnv(key: string): string {
    const value = this.configService.get<string>(key);
    if (!value) throw new Error(`Missing required env var: ${key}`);
    return value;
  }
}
