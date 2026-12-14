import type { MigrationInterface, QueryRunner } from 'typeorm';

/** The articles of a touch that had no video in the folder at touch time (owner, 2026-12-14): the sheet lists them so she can add the videos. */
export class TouchMissingVideos1794800000000 implements MigrationInterface {
  name = 'TouchMissingVideos1794800000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "touch_attempts" ADD COLUMN "missingVideos" jsonb`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "touch_attempts" DROP COLUMN "missingVideos"`);
  }
}
