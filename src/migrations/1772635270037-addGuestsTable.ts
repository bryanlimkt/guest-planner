import { MigrationInterface, QueryRunner } from "typeorm";

export class AddGuestsTable1772635270037 implements MigrationInterface {
    name = 'AddGuestsTable1772635270037'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`CREATE TYPE "public"."guests_family_side_enum" AS ENUM('BRIDE', 'GROOM')`);
        await queryRunner.query(`CREATE TABLE "guests" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "name" text NOT NULL, "table_number" integer NOT NULL, "additional_pax_of" uuid, "is_present" boolean NOT NULL DEFAULT false, "is_primary_guest" boolean NOT NULL DEFAULT false, "parking_coupon" integer NOT NULL DEFAULT '0', "family_side" "public"."guests_family_side_enum" NOT NULL, CONSTRAINT "PK_4948267e93869ddcc6b340a2c46" PRIMARY KEY ("id"))`);
        await queryRunner.query(`ALTER TABLE "guests" ADD CONSTRAINT "FK_e3a9923e59750df9e1e72669e53" FOREIGN KEY ("additional_pax_of") REFERENCES "guests"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "guests" DROP CONSTRAINT "FK_e3a9923e59750df9e1e72669e53"`);
        await queryRunner.query(`DROP TABLE "guests"`);
        await queryRunner.query(`DROP TYPE "public"."guests_family_side_enum"`);
    }

}
