import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { AppConfigService } from '../config/app-config.service';
import { formatKyivDateKey, getKyivHourMinute } from '../kyiv-time';
import { ReportRunStatusService } from '../report-run-status/report-run-status.service';
import { TelegramService } from '../telegram/telegram.service';
import { TouchStatsService } from '../touch-stats/touch-stats.service';
import { TOUCH_STATS_TIMES } from '../touch-stats/touch-stats.constants';
import { CLOCK_CHECK_MS, MORNING_PASS_HOUR, NEW_BOT_INTERVAL_MS, NEW_BOT_STATUS, TICK_INTERVAL_MS } from './touch.constants';
import { formatTouchError } from './touch-messages';
import { TouchNewBotService } from './touch-new-bot.service';
import { isInsideTouchWindow } from './touch-time';
import { TouchApprovalService } from './touch-approval.service';
import { TouchForceService } from './touch-force.service';
import { TouchMorningService } from './touch-morning.service';
import { TouchTickService } from './touch-tick.service';
import { runInSitniksLane } from '../sitniks-client/sitniks-lane';

/**
 * The only clock of the touch bot. With TOUCH_MODE unset ("off") it starts nothing at all. Otherwise: the 08:00
 * morning pass once a day (Kyiv time, every day — the shop has no days off), and the 10-minute check the rest of
 * the time. Never two at once, and the check yields while the twice-daily report runs (contractor's rule,
 * 2026-09-16: no second timer on the Sitniks API during the report). See schedule.md.
 */
@Injectable()
export class TouchSchedulerService implements OnModuleInit {
  private readonly logger = new Logger(TouchSchedulerService.name);
  private running = false;
  private lastTickAt = 0;
  private lastMorningDay: string | null = null;
  /** "2026-12-02 15:30": the last statistics refresh that ran, so each time of the day runs once. */
  private lastStatsRun: string | null = null;
  private lastNewBotAt = 0;

  constructor(
    private readonly appConfig: AppConfigService,
    private readonly reportRunStatusService: ReportRunStatusService,
    private readonly touchTickService: TouchTickService,
    private readonly touchMorningService: TouchMorningService,
    private readonly touchApprovalService: TouchApprovalService,
    private readonly touchForceService: TouchForceService,
    private readonly touchStatsService: TouchStatsService,
    private readonly telegramService: TelegramService,
    private readonly touchNewBotService: TouchNewBotService,
  ) {}

  onModuleInit(): void {
    const mode = this.appConfig.getTouchMode();
    if (mode === 'off') {
      this.logger.log('Touch bot is off (TOUCH_MODE is not set to dry-run or live) — nothing is scheduled');
      return;
    }
    this.logger.log(`Touch bot starts in "${mode}" mode, target statuses "${this.appConfig.getTouchTargetStatuses().join(', ')}"`);
    this.touchApprovalService.startListening({
      onForce: (attemptId) => runInSitniksLane('touch-vybir', () => this.touchForceService.forceTouch(attemptId)),
      onRetry: (chatId) => runInSitniksLane('touch-vybir', () => this.touchForceService.retryTouch(chatId)),
      onTextOnly: (chatId) => runInSitniksLane('touch-vybir', () => this.touchForceService.textOnlyTouch(chatId)),
    });
    setInterval(() => {
      this.checkClock().catch((error) => this.logger.error(`Touch clock failed: ${(error as Error).message}`));
    }, CLOCK_CHECK_MS);
  }

  /** The «Вибір товару» check always comes before the new-bot touches (owner, 2026-12-19). */
  private async checkClock(): Promise<void> {
    if (this.running) return;
    if (await this.runDailyJob()) return;
    if (this.isTickDue()) {
      await this.runTick();
      return;
    }
    await this.runNewBotPass();
  }

  /** Not at night: nothing is sent then, and the 08:00 morning pass reads every chat anyway (owner, 2026-12-20). */
  private isTickDue(): boolean {
    if (!isInsideTouchWindow({ now: new Date(), window: this.appConfig.getTouchWindow() })) return false;
    return Date.now() - this.lastTickAt >= TICK_INTERVAL_MS;
  }

  private async runTick(): Promise<void> {
    if (this.reportRunStatusService.isBusy()) {
      this.logger.log('Skipping the touch check — the twice-daily report is running');
      return;
    }
    // Counted from the end of the check: a long check must still leave the new-bot touches their turn.
    await this.runGuarded('Проверка касаний', () => runInSitniksLane('touch-vybir', () => this.touchTickService.runTick()));
    this.lastTickAt = Date.now();
  }

  /** The daily jobs: the 08:00 morning pass and the touch statistics at 06:00 and 15:30. True when one of them ran. */
  private async runDailyJob(): Promise<boolean> {
    const dayKey = formatKyivDateKey(new Date());
    const { hour, minute } = getKyivHourMinute();
    if (hour === MORNING_PASS_HOUR && this.lastMorningDay !== dayKey) {
      this.lastMorningDay = dayKey;
      await this.runGuarded('Утренний разбор', () => runInSitniksLane('touch-vybir', () => this.touchMorningService.runMorningPass()));
      return true;
    }
    const clock = `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
    // Due from its minute to the end of that hour, so a busy minute does not make it miss the day.
    const statsTime = TOUCH_STATS_TIMES.find((time) => time.slice(0, 2) === clock.slice(0, 2) && time <= clock);
    if (!statsTime || this.lastStatsRun === `${dayKey} ${statsTime}`) return false;

    this.lastStatsRun = `${dayKey} ${statsTime}`;
    await this.runGuarded('Статистика касаний', () => runInSitniksLane('reports', () => this.touchStatsService.refresh({ shouldStop: () => this.reportRunStatusService.isBusy() })));
    return true;
  }

  /**
   * The new-bot text touch (owner, 2026-12-03): every 20 minutes inside the touch window, while its status is a target
   * one, only between two «Вибір товару» checks. A pass stopped for that check goes on from where it stopped.
   */
  private async runNewBotPass(): Promise<void> {
    if (!this.appConfig.getTouchTargetStatuses().includes(NEW_BOT_STATUS)) return;
    if (!this.touchNewBotService.hasLeftOver() && Date.now() - this.lastNewBotAt < NEW_BOT_INTERVAL_MS) return;
    if (!isInsideTouchWindow({ now: new Date(), window: this.appConfig.getTouchWindow() }) || this.reportRunStatusService.isBusy()) return;

    if (!this.touchNewBotService.hasLeftOver()) this.lastNewBotAt = Date.now();
    await this.runGuarded('Касания «Новий БОТ»', () => runInSitniksLane('touch-new-bot', () => this.touchNewBotService.runPass({ shouldStop: () => this.reportRunStatusService.isBusy() || this.isTickDue() })));
  }

  /** A failed run must not stop the clock, and the owner should hear about it. */
  private async runGuarded(title: string, job: () => Promise<void>): Promise<void> {
    this.running = true;
    try {
      await job();
    } catch (error) {
      const message = `${title}: ${(error as Error).message}`;
      this.logger.error(message);
      await this.telegramService.sendOwnerMessage(formatTouchError(message)).catch(() => undefined);
    } finally {
      this.running = false;
    }
  }
}
