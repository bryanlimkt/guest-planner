import { MigrationInterface, QueryRunner } from "typeorm";

export class AddEasyIdentifierToTenantAndCommentsToGuest1772724759002 implements MigrationInterface {
    name = 'AddEasyIdentifierToTenantAndCommentsToGuest1772724759002'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "tenants" ADD "easy_identifier" text NOT NULL`);
        await queryRunner.query(`ALTER TABLE "tenants" ADD CONSTRAINT "UQ_c97dd4d5d7b8c96aeaf16f4be0c" UNIQUE ("easy_identifier")`);
        await queryRunner.query(`ALTER TABLE "guests" ADD "comments" text`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "guests" DROP COLUMN "comments"`);
        await queryRunner.query(`ALTER TABLE "tenants" DROP CONSTRAINT "UQ_c97dd4d5d7b8c96aeaf16f4be0c"`);
        await queryRunner.query(`ALTER TABLE "tenants" DROP COLUMN "easy_identifier"`);
    }

}
