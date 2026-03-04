import { MigrationInterface, QueryRunner } from "typeorm";

export class AddTenantIdToGuest1772635611265 implements MigrationInterface {
    name = 'AddTenantIdToGuest1772635611265'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "guests" ADD "tenant_id" uuid NOT NULL`);
        await queryRunner.query(`ALTER TABLE "guests" ADD CONSTRAINT "FK_1e3617f419dde1dd070850e27d2" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "guests" DROP CONSTRAINT "FK_1e3617f419dde1dd070850e27d2"`);
        await queryRunner.query(`ALTER TABLE "guests" DROP COLUMN "tenant_id"`);
    }

}
