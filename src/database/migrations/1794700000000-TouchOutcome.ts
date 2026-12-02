import type { MigrationInterface, QueryRunner } from 'typeorm';

/** What came of a touch (owner, 2026-12-02): when the client answered, when the order got its waybill, when that was last checked. */
export class TouchOutcome1794700000000 implements MigrationInterface {
  name = 'TouchOutcome1794700000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "touch_attempts" ADD COLUMN "repliedAt" TIMESTAMP`);
    await queryRunner.query(`ALTER TABLE "touch_attempts" ADD COLUMN "orderedAt" TIMESTAMP`);
    await queryRunner.query(`ALTER TABLE "touch_attempts" ADD COLUMN "outcomeCheckedAt" TIMESTAMP`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "touch_attempts" DROP COLUMN "outcomeCheckedAt"`);
    await queryRunner.query(`ALTER TABLE "touch_attempts" DROP COLUMN "orderedAt"`);
    await queryRunner.query(`ALTER TABLE "touch_attempts" DROP COLUMN "repliedAt"`);
  }
}
