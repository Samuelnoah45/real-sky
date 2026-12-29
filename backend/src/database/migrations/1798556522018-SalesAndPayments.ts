import { MigrationInterface, QueryRunner } from "typeorm";

const EVERYTHING = { 'sales.read': 'company', 'sales.create': 'company', 'sales.update': 'company', 'sales.change_terms': 'company', 'sales.cancel': 'company', 'payment_plans.manage': 'company', 'payments.read': 'company', 'payments.record': 'company', 'payments.confirm': 'company' };
// What each built-in role gets, frozen as of this migration.
const GRANTS: Record<string, Record<string, string>> = {
  owner: EVERYTHING,
  company_admin: EVERYTHING,
  branch_manager: { 'sales.read': 'branch', 'sales.create': 'company', 'sales.update': 'branch', 'sales.change_terms': 'branch', 'sales.cancel': 'branch', 'payments.read': 'branch', 'payments.record': 'branch' },
  sales_manager: { 'sales.read': 'team', 'sales.create': 'company', 'sales.update': 'team', 'payments.read': 'team', 'payments.record': 'team' },
  sales_agent: { 'sales.read': 'own', 'sales.create': 'company', 'payments.read': 'own', 'payments.record': 'own' },
  finance_officer: { 'sales.read': 'company', 'payment_plans.manage': 'company', 'payments.read': 'company', 'payments.record': 'company', 'payments.confirm': 'company' },
};

export class SalesAndPayments1798556522018 implements MigrationInterface {
    name = 'SalesAndPayments1798556522018'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`CREATE TABLE "installments" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "company_id" uuid NOT NULL, "sale_id" uuid NOT NULL, "sequence" integer NOT NULL, "label" character varying NOT NULL, "due_on" date, "milestone" character varying, "amount" numeric(14,2) NOT NULL, "paid_amount" numeric(14,2) NOT NULL DEFAULT '0', CONSTRAINT "CHK_installments_amounts" CHECK ("amount" > 0 AND "paid_amount" >= 0 AND "paid_amount" <= "amount"), CONSTRAINT "PK_c74e44aa06bdebef2af0a93da1b" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE INDEX "IDX_dee535dd3f5e5c2b65b15989a6" ON "installments" ("company_id", "due_on") `);
        await queryRunner.query(`CREATE UNIQUE INDEX "IDX_9936f4e555b9644a0f2fd6f15d" ON "installments" ("sale_id", "sequence") `);
        await queryRunner.query(`CREATE TABLE "payment_plans" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "company_id" uuid NOT NULL, "site_id" uuid, "name" character varying NOT NULL, "description" text, "stages" jsonb NOT NULL, "is_active" boolean NOT NULL DEFAULT true, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_8f05aee900e96c2e0c24df48262" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE INDEX "IDX_762f344223bdeae3eb38e94b7f" ON "payment_plans" ("site_id") `);
        await queryRunner.query(`CREATE UNIQUE INDEX "IDX_68983fbfeb548bd3b8c1e10111" ON "payment_plans" ("company_id", "name") `);
        await queryRunner.query(`CREATE TYPE "public"."reservation_status" AS ENUM('active', 'converted', 'expired', 'cancelled')`);
        await queryRunner.query(`CREATE TABLE "reservations" ("company_id" uuid NOT NULL, "owner_user_id" uuid, "team_id" uuid, "branch_id" uuid, "id" uuid NOT NULL DEFAULT uuid_generate_v4(), "lead_id" uuid NOT NULL, "customer_id" uuid NOT NULL, "unit_id" uuid NOT NULL, "status" "public"."reservation_status" NOT NULL DEFAULT 'active', "price" numeric(14,2), "fee_amount" numeric(14,2) NOT NULL DEFAULT '0', "expires_at" TIMESTAMP WITH TIME ZONE, "notes" text, "closed_at" TIMESTAMP WITH TIME ZONE, "closed_reason" text, "created_by_id" uuid, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_da95cef71b617ac35dc5bcda243" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE INDEX "IDX_24a45899e21dd0c85a8b451cfd" ON "reservations" ("company_id") `);
        await queryRunner.query(`CREATE INDEX "IDX_4d688d51e7e9f34489449933bd" ON "reservations" ("owner_user_id") `);
        await queryRunner.query(`CREATE INDEX "IDX_92903d9edc796b83d7dfe766b6" ON "reservations" ("team_id") `);
        await queryRunner.query(`CREATE INDEX "IDX_30266aeb26fc1c25d3ea098b13" ON "reservations" ("branch_id") `);
        await queryRunner.query(`CREATE INDEX "IDX_eaf39234799fd55a3c34fb14ab" ON "reservations" ("lead_id") `);
        await queryRunner.query(`CREATE INDEX "IDX_f63cb79a34cdf2d47ab23f31a8" ON "reservations" ("customer_id") `);
        await queryRunner.query(`CREATE INDEX "IDX_1547c49df2bcc237f0fb5a594f" ON "reservations" ("unit_id") `);
        await queryRunner.query(`CREATE INDEX "IDX_08ae520ce0107f8d5727ff6361" ON "reservations" ("company_id", "status", "expires_at") `);
        await queryRunner.query(`CREATE UNIQUE INDEX "UQ_reservations_active_lead" ON "reservations" ("lead_id") WHERE "status" = 'active'`);
        await queryRunner.query(`CREATE UNIQUE INDEX "UQ_reservations_active_unit" ON "reservations" ("unit_id") WHERE "status" = 'active'`);
        await queryRunner.query(`CREATE TYPE "public"."sale_status" AS ENUM('contract_signed', 'paying', 'completed', 'cancelled')`);
        await queryRunner.query(`CREATE TABLE "sales" ("company_id" uuid NOT NULL, "owner_user_id" uuid, "team_id" uuid, "branch_id" uuid, "id" uuid NOT NULL DEFAULT uuid_generate_v4(), "lead_id" uuid NOT NULL, "customer_id" uuid NOT NULL, "site_id" uuid NOT NULL, "unit_id" uuid NOT NULL, "reservation_id" uuid, "sold_by_id" uuid, "contract_number" character varying, "signed_on" date NOT NULL, "list_price" numeric(14,2) NOT NULL, "final_price" numeric(14,2) NOT NULL, "paid_amount" numeric(14,2) NOT NULL DEFAULT '0', "currency" character varying NOT NULL DEFAULT 'ETB', "payment_plan_id" uuid, "plan_name" character varying NOT NULL, "status" "public"."sale_status" NOT NULL DEFAULT 'contract_signed', "handed_over_on" date, "notes" text, "cancelled_at" TIMESTAMP WITH TIME ZONE, "cancelled_reason" text, "created_by_id" uuid, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "CHK_sales_price" CHECK ("final_price" > 0), CONSTRAINT "PK_4f0bc990ae81dba46da680895ea" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE INDEX "IDX_6126ce1093dd7ed2d023c47633" ON "sales" ("company_id") `);
        await queryRunner.query(`CREATE INDEX "IDX_72b815f0b0cffdd736fe170788" ON "sales" ("owner_user_id") `);
        await queryRunner.query(`CREATE INDEX "IDX_1e9e7942d6a97ae2996229a9d8" ON "sales" ("team_id") `);
        await queryRunner.query(`CREATE INDEX "IDX_236f3154522de80a98f87c66b8" ON "sales" ("branch_id") `);
        await queryRunner.query(`CREATE INDEX "IDX_4b5d9d17033166db032a47f82b" ON "sales" ("lead_id") `);
        await queryRunner.query(`CREATE INDEX "IDX_c51005b2b06cec7aa17462c54f" ON "sales" ("customer_id") `);
        await queryRunner.query(`CREATE INDEX "IDX_23977df8f5b71fb29028e448c7" ON "sales" ("site_id") `);
        await queryRunner.query(`CREATE INDEX "IDX_297605f979cc5fae394dabe620" ON "sales" ("sold_by_id") `);
        await queryRunner.query(`CREATE INDEX "IDX_e98d81a9c5c4d5eabb5c6de330" ON "sales" ("company_id", "status") `);
        await queryRunner.query(`CREATE UNIQUE INDEX "UQ_sales_live_lead" ON "sales" ("lead_id") WHERE "status" <> 'cancelled'`);
        await queryRunner.query(`CREATE UNIQUE INDEX "UQ_sales_live_unit" ON "sales" ("unit_id") WHERE "status" <> 'cancelled'`);
        await queryRunner.query(`CREATE TABLE "payment_receipts" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "company_id" uuid NOT NULL, "payment_id" uuid NOT NULL, "storage_key" character varying NOT NULL, "file_name" character varying NOT NULL, "mime_type" character varying NOT NULL, "size_bytes" integer NOT NULL, "sha256" character(64) NOT NULL, "uploaded_by_id" uuid, "uploaded_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_42242bb7e01c7d075b35bd13fe0" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE INDEX "IDX_07cd2270867e279ab281778588" ON "payment_receipts" ("payment_id") `);
        await queryRunner.query(`CREATE INDEX "IDX_dbd8a04f50af63f40d11989ac7" ON "payment_receipts" ("company_id", "sha256") `);
        await queryRunner.query(`CREATE TYPE "public"."payment_method" AS ENUM('bank_transfer', 'cash', 'mobile_money', 'cheque')`);
        await queryRunner.query(`CREATE TYPE "public"."payment_status" AS ENUM('pending_confirmation', 'confirmed', 'rejected', 'reversed')`);
        await queryRunner.query(`CREATE TABLE "payments" ("company_id" uuid NOT NULL, "owner_user_id" uuid, "team_id" uuid, "branch_id" uuid, "id" uuid NOT NULL DEFAULT uuid_generate_v4(), "lead_id" uuid NOT NULL, "customer_id" uuid NOT NULL, "reservation_id" uuid, "sale_id" uuid, "amount" numeric(14,2) NOT NULL, "currency" character varying NOT NULL DEFAULT 'ETB', "method" "public"."payment_method" NOT NULL, "bank" character varying NOT NULL DEFAULT '', "reference" character varying, "paid_on" date NOT NULL, "status" "public"."payment_status" NOT NULL DEFAULT 'pending_confirmation', "note" text, "rejected_reason" text, "reverses_payment_id" uuid, "uploaded_by_id" uuid, "checked_by_id" uuid, "checked_at" TIMESTAMP WITH TIME ZONE, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "CHK_payments_rejected" CHECK (("status" = 'rejected') = ("rejected_reason" IS NOT NULL)), CONSTRAINT "CHK_payments_target" CHECK ("sale_id" IS NOT NULL OR "reservation_id" IS NOT NULL), CONSTRAINT "CHK_payments_amount" CHECK (("reverses_payment_id" IS NULL AND "amount" > 0) OR ("reverses_payment_id" IS NOT NULL AND "amount" < 0)), CONSTRAINT "PK_197ab7af18c93fbb0c9b28b4a59" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE INDEX "IDX_4781cf05f36ba314cdd314c0c6" ON "payments" ("company_id") `);
        await queryRunner.query(`CREATE INDEX "IDX_a54fa554beb2ffe4e2abc41ff2" ON "payments" ("owner_user_id") `);
        await queryRunner.query(`CREATE INDEX "IDX_9904ad960ea30864e6970bff1d" ON "payments" ("team_id") `);
        await queryRunner.query(`CREATE INDEX "IDX_b50ef2c264e6c0fda8c639935a" ON "payments" ("branch_id") `);
        await queryRunner.query(`CREATE INDEX "IDX_1594d339619ca97f5f007673c2" ON "payments" ("lead_id") `);
        await queryRunner.query(`CREATE INDEX "IDX_d0b02233df1c52323107fe7b4d" ON "payments" ("customer_id") `);
        await queryRunner.query(`CREATE INDEX "IDX_9ed5ff4942e09edfd44ee0ccf0" ON "payments" ("reservation_id") `);
        await queryRunner.query(`CREATE INDEX "IDX_a9272c4415ef64294b104e378a" ON "payments" ("sale_id") `);
        await queryRunner.query(`CREATE UNIQUE INDEX "UQ_payments_reverses" ON "payments" ("reverses_payment_id") WHERE "reverses_payment_id" IS NOT NULL`);
        await queryRunner.query(`CREATE UNIQUE INDEX "UQ_payments_reference" ON "payments" ("company_id", "bank", "reference") WHERE "reference" IS NOT NULL AND "status" IN ('pending_confirmation', 'confirmed') AND "reverses_payment_id" IS NULL`);
        await queryRunner.query(`CREATE INDEX "IDX_7a54fc89964be67e4f72e4cd6f" ON "payments" ("company_id", "reference") `);
        await queryRunner.query(`CREATE INDEX "IDX_3bcabb617e5c9edb58af46847a" ON "payments" ("company_id", "status", "created_at") `);
        await queryRunner.query(`ALTER TYPE "public"."customer_activity_type" RENAME TO "customer_activity_type_old"`);
        await queryRunner.query(`CREATE TYPE "public"."customer_activity_type" AS ENUM('note', 'call', 'sms', 'telegram', 'whatsapp', 'email', 'meeting', 'lead_created', 'stage_change', 'assigned', 'follow_up', 'visit', 'reservation', 'sale', 'payment')`);
        await queryRunner.query(`ALTER TABLE "customer_activities" ALTER COLUMN "type" TYPE "public"."customer_activity_type" USING "type"::"text"::"public"."customer_activity_type"`);
        await queryRunner.query(`DROP TYPE "public"."customer_activity_type_old"`);
        await queryRunner.query(`ALTER TABLE "companies" ALTER COLUMN "settings" SET DEFAULT '{"defaultLanguage":"en","calendar":"gregorian","currency":"ETB","inviteExpiryDays":7,"maxFailedLogins":5,"lockoutMinutes":15,"staleLeadDays":7,"reservationDays":7,"reservationFee":0}'`);
        await queryRunner.query(`ALTER TABLE "installments" ADD CONSTRAINT "FK_abe14dbc67a18aef2f890504cd4" FOREIGN KEY ("sale_id") REFERENCES "sales"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "payment_plans" ADD CONSTRAINT "FK_762f344223bdeae3eb38e94b7f3" FOREIGN KEY ("site_id") REFERENCES "sites"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "reservations" ADD CONSTRAINT "FK_eaf39234799fd55a3c34fb14ab1" FOREIGN KEY ("lead_id") REFERENCES "leads"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "reservations" ADD CONSTRAINT "FK_f63cb79a34cdf2d47ab23f31a8b" FOREIGN KEY ("customer_id") REFERENCES "customers"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "reservations" ADD CONSTRAINT "FK_1547c49df2bcc237f0fb5a594f7" FOREIGN KEY ("unit_id") REFERENCES "units"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "sales" ADD CONSTRAINT "FK_4b5d9d17033166db032a47f82ba" FOREIGN KEY ("lead_id") REFERENCES "leads"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "sales" ADD CONSTRAINT "FK_c51005b2b06cec7aa17462c54f5" FOREIGN KEY ("customer_id") REFERENCES "customers"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "sales" ADD CONSTRAINT "FK_23977df8f5b71fb29028e448c72" FOREIGN KEY ("site_id") REFERENCES "sites"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "sales" ADD CONSTRAINT "FK_1dfdf4038a02de30d940943e2fc" FOREIGN KEY ("unit_id") REFERENCES "units"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "sales" ADD CONSTRAINT "FK_50780cf24053118938ecf2502d3" FOREIGN KEY ("reservation_id") REFERENCES "reservations"("id") ON DELETE SET NULL ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "sales" ADD CONSTRAINT "FK_76e82fd04ef19d790d3993e2629" FOREIGN KEY ("payment_plan_id") REFERENCES "payment_plans"("id") ON DELETE SET NULL ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "payment_receipts" ADD CONSTRAINT "FK_07cd2270867e279ab2817785882" FOREIGN KEY ("payment_id") REFERENCES "payments"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "payments" ADD CONSTRAINT "FK_1594d339619ca97f5f007673c29" FOREIGN KEY ("lead_id") REFERENCES "leads"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "payments" ADD CONSTRAINT "FK_d0b02233df1c52323107fe7b4d7" FOREIGN KEY ("customer_id") REFERENCES "customers"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "payments" ADD CONSTRAINT "FK_9ed5ff4942e09edfd44ee0ccf01" FOREIGN KEY ("reservation_id") REFERENCES "reservations"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "payments" ADD CONSTRAINT "FK_a9272c4415ef64294b104e378ac" FOREIGN KEY ("sale_id") REFERENCES "sales"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "payments" ADD CONSTRAINT "FK_4e117c295f4eaa8a76c4915f201" FOREIGN KEY ("reverses_payment_id") REFERENCES "payments"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`);

        // Companies that already exist get the same roles and settings as new ones.
        for (const [key, grants] of Object.entries(GRANTS)) {
            await queryRunner.query(`UPDATE roles SET permissions = $1::jsonb || permissions WHERE key = $2 AND is_system`, [JSON.stringify(grants), key]);
        }
        await queryRunner.query(`UPDATE companies SET settings = '{"reservationDays": 7, "reservationFee": 0}'::jsonb || settings`);
        // Leads that already hold a home as reserved get their reservation, with no end date, so
        // no home is given up by surprise.
        await queryRunner.query(`
            INSERT INTO reservations (company_id, owner_user_id, team_id, branch_id, lead_id, customer_id, unit_id, price, created_at)
            SELECT l.company_id, l.owner_user_id, l.team_id, l.branch_id, l.id, l.customer_id, l.unit_id, u.price, l.stage_changed_at
            FROM leads l JOIN units u ON u.id = l.unit_id WHERE l.stage = 'reserved'`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        // The older version has no words for these history entries.
        await queryRunner.query(`DELETE FROM customer_activities WHERE type IN ('reservation', 'sale', 'payment')`);
        await queryRunner.query(`UPDATE roles SET permissions = permissions - $1::text[]`, [Object.keys(EVERYTHING)]);
        await queryRunner.query(`UPDATE companies SET settings = settings - 'reservationDays' - 'reservationFee'`);
        await queryRunner.query(`ALTER TABLE "payments" DROP CONSTRAINT "FK_4e117c295f4eaa8a76c4915f201"`);
        await queryRunner.query(`ALTER TABLE "payments" DROP CONSTRAINT "FK_a9272c4415ef64294b104e378ac"`);
        await queryRunner.query(`ALTER TABLE "payments" DROP CONSTRAINT "FK_9ed5ff4942e09edfd44ee0ccf01"`);
        await queryRunner.query(`ALTER TABLE "payments" DROP CONSTRAINT "FK_d0b02233df1c52323107fe7b4d7"`);
        await queryRunner.query(`ALTER TABLE "payments" DROP CONSTRAINT "FK_1594d339619ca97f5f007673c29"`);
        await queryRunner.query(`ALTER TABLE "payment_receipts" DROP CONSTRAINT "FK_07cd2270867e279ab2817785882"`);
        await queryRunner.query(`ALTER TABLE "sales" DROP CONSTRAINT "FK_76e82fd04ef19d790d3993e2629"`);
        await queryRunner.query(`ALTER TABLE "sales" DROP CONSTRAINT "FK_50780cf24053118938ecf2502d3"`);
        await queryRunner.query(`ALTER TABLE "sales" DROP CONSTRAINT "FK_1dfdf4038a02de30d940943e2fc"`);
        await queryRunner.query(`ALTER TABLE "sales" DROP CONSTRAINT "FK_23977df8f5b71fb29028e448c72"`);
        await queryRunner.query(`ALTER TABLE "sales" DROP CONSTRAINT "FK_c51005b2b06cec7aa17462c54f5"`);
        await queryRunner.query(`ALTER TABLE "sales" DROP CONSTRAINT "FK_4b5d9d17033166db032a47f82ba"`);
        await queryRunner.query(`ALTER TABLE "reservations" DROP CONSTRAINT "FK_1547c49df2bcc237f0fb5a594f7"`);
        await queryRunner.query(`ALTER TABLE "reservations" DROP CONSTRAINT "FK_f63cb79a34cdf2d47ab23f31a8b"`);
        await queryRunner.query(`ALTER TABLE "reservations" DROP CONSTRAINT "FK_eaf39234799fd55a3c34fb14ab1"`);
        await queryRunner.query(`ALTER TABLE "payment_plans" DROP CONSTRAINT "FK_762f344223bdeae3eb38e94b7f3"`);
        await queryRunner.query(`ALTER TABLE "installments" DROP CONSTRAINT "FK_abe14dbc67a18aef2f890504cd4"`);
        await queryRunner.query(`ALTER TABLE "companies" ALTER COLUMN "settings" SET DEFAULT '{"calendar": "gregorian", "currency": "ETB", "staleLeadDays": 7, "lockoutMinutes": 15, "defaultLanguage": "en", "maxFailedLogins": 5, "inviteExpiryDays": 7}'`);
        await queryRunner.query(`CREATE TYPE "public"."customer_activity_type_old" AS ENUM('note', 'call', 'sms', 'telegram', 'whatsapp', 'email', 'meeting', 'lead_created', 'stage_change', 'assigned', 'follow_up', 'visit')`);
        await queryRunner.query(`ALTER TABLE "customer_activities" ALTER COLUMN "type" TYPE "public"."customer_activity_type_old" USING "type"::"text"::"public"."customer_activity_type_old"`);
        await queryRunner.query(`DROP TYPE "public"."customer_activity_type"`);
        await queryRunner.query(`ALTER TYPE "public"."customer_activity_type_old" RENAME TO "customer_activity_type"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_3bcabb617e5c9edb58af46847a"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_7a54fc89964be67e4f72e4cd6f"`);
        await queryRunner.query(`DROP INDEX "public"."UQ_payments_reference"`);
        await queryRunner.query(`DROP INDEX "public"."UQ_payments_reverses"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_a9272c4415ef64294b104e378a"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_9ed5ff4942e09edfd44ee0ccf0"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_d0b02233df1c52323107fe7b4d"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_1594d339619ca97f5f007673c2"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_b50ef2c264e6c0fda8c639935a"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_9904ad960ea30864e6970bff1d"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_a54fa554beb2ffe4e2abc41ff2"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_4781cf05f36ba314cdd314c0c6"`);
        await queryRunner.query(`DROP TABLE "payments"`);
        await queryRunner.query(`DROP TYPE "public"."payment_status"`);
        await queryRunner.query(`DROP TYPE "public"."payment_method"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_dbd8a04f50af63f40d11989ac7"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_07cd2270867e279ab281778588"`);
        await queryRunner.query(`DROP TABLE "payment_receipts"`);
        await queryRunner.query(`DROP INDEX "public"."UQ_sales_live_unit"`);
        await queryRunner.query(`DROP INDEX "public"."UQ_sales_live_lead"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_e98d81a9c5c4d5eabb5c6de330"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_297605f979cc5fae394dabe620"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_23977df8f5b71fb29028e448c7"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_c51005b2b06cec7aa17462c54f"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_4b5d9d17033166db032a47f82b"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_236f3154522de80a98f87c66b8"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_1e9e7942d6a97ae2996229a9d8"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_72b815f0b0cffdd736fe170788"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_6126ce1093dd7ed2d023c47633"`);
        await queryRunner.query(`DROP TABLE "sales"`);
        await queryRunner.query(`DROP TYPE "public"."sale_status"`);
        await queryRunner.query(`DROP INDEX "public"."UQ_reservations_active_unit"`);
        await queryRunner.query(`DROP INDEX "public"."UQ_reservations_active_lead"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_08ae520ce0107f8d5727ff6361"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_1547c49df2bcc237f0fb5a594f"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_f63cb79a34cdf2d47ab23f31a8"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_eaf39234799fd55a3c34fb14ab"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_30266aeb26fc1c25d3ea098b13"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_92903d9edc796b83d7dfe766b6"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_4d688d51e7e9f34489449933bd"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_24a45899e21dd0c85a8b451cfd"`);
        await queryRunner.query(`DROP TABLE "reservations"`);
        await queryRunner.query(`DROP TYPE "public"."reservation_status"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_68983fbfeb548bd3b8c1e10111"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_762f344223bdeae3eb38e94b7f"`);
        await queryRunner.query(`DROP TABLE "payment_plans"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_9936f4e555b9644a0f2fd6f15d"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_dee535dd3f5e5c2b65b15989a6"`);
        await queryRunner.query(`DROP TABLE "installments"`);
    }

}
