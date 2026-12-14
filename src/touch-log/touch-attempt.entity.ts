import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn, Unique } from 'typeorm';
import type { PlannedVideo, TouchState } from './touch-log.types';

/**
 * One touch of one chat, keyed by the manager message it follows ("anchor"). It holds what the bot
 * watches (when it first saw the client read the anchor) and what it did (the texts, the video, the
 * outcome). It is also the only proof that a touch was made, so a chat is never touched twice.
 */
@Entity('touch_attempts')
@Unique('UQ_touch_attempts_chat_anchor', ['chatId', 'anchorMessageId'])
export class TouchAttemptEntity {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column()
  chatId!: string;

  @Column()
  anchorMessageId!: string;

  /** Kept so a message to the owner can name the client without asking Sitniks again. */
  @Column()
  clientName!: string;

  /** The Sitniks status the chat was in — the real status counts toward the owner's first-30 approvals. */
  @Column()
  sourceStatus!: string;

  @Column({ type: 'varchar', length: 24 })
  state!: TouchState;

  /** The first time the bot saw the client having read the anchor; Sitniks gives no read time itself. */
  @Column({ type: 'timestamp', nullable: true })
  readSeenAt!: Date | null;

  @Column({ type: 'varchar', nullable: true })
  article!: string | null;

  @Column({ type: 'jsonb', nullable: true })
  videos!: PlannedVideo[] | null;

  /** Articles from the chat's note that had no video when the touch was planned; they went out without one (owner, 2026-12-14). */
  @Column({ type: 'jsonb', nullable: true })
  missingVideos!: string[] | null;

  /** The one message that follows the video: a warm line about the bag and the closing question. */
  @Column({ type: 'text', nullable: true })
  messageText!: string | null;

  /** Telegram message id of the approval request sent to the owner. */
  @Column({ type: 'int', nullable: true })
  approvalMessageId!: number | null;

  /** Why the dialog said no touch (Russian, for the owner); set together with the state 'skipped'. */
  @Column({ type: 'text', nullable: true })
  skipReason!: string | null;

  /** When the owner was told that the article or the video is missing — said once per anchor. */
  @Column({ type: 'timestamp', nullable: true })
  missingAlertedAt!: Date | null;

  /** What exactly she was told (the status and the missing articles): a changed note is told again. */
  @Column({ type: 'text', nullable: true })
  missingAlertedKey!: string | null;

  @Column({ type: 'timestamp', nullable: true })
  touchedAt!: Date | null;

  /** The client's first message after the touch, within the counting window (see touch-stats). */
  @Column({ type: 'timestamp', nullable: true })
  repliedAt!: Date | null;

  /** When the client sent a payment receipt after the manager's payment details (before 2026-12-03: when the chat got "додано ТТН"), within the counting window. */
  @Column({ type: 'timestamp', nullable: true })
  orderedAt!: Date | null;

  @Column({ type: 'timestamp', nullable: true })
  outcomeCheckedAt!: Date | null;

  @CreateDateColumn()
  createdAt!: Date;
}
