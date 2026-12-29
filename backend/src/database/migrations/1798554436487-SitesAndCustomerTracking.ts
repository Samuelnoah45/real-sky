import { MigrationInterface, QueryRunner } from "typeorm";

// What each built-in role gets, frozen as of this migration.
const GRANTS: Record<string, Record<string, string>> = {
  owner: { 'leads.read': 'company', 'leads.create': 'company', 'leads.update': 'company', 'leads.assign': 'company', 'leads.delete': 'company', 'follow_ups.read': 'company', 'follow_ups.manage': 'company', 'visits.read': 'company', 'visits.manage': 'company', 'sites.read': 'company', 'sites.manage': 'company' },
  company_admin: { 'leads.read': 'company', 'leads.create': 'company', 'leads.update': 'company', 'leads.assign': 'company', 'leads.delete': 'company', 'follow_ups.read': 'company', 'follow_ups.manage': 'company', 'visits.read': 'company', 'visits.manage': 'company', 'sites.read': 'company', 'sites.manage': 'company' },
  branch_manager: { 'leads.read': 'branch', 'leads.create': 'company', 'leads.update': 'branch', 'leads.assign': 'branch', 'leads.delete': 'branch', 'follow_ups.read': 'branch', 'follow_ups.manage': 'branch', 'visits.read': 'branch', 'visits.manage': 'branch', 'sites.read': 'company' },
  sales_manager: { 'leads.read': 'team', 'leads.create': 'company', 'leads.update': 'team', 'leads.assign': 'branch', 'follow_ups.read': 'team', 'follow_ups.manage': 'team', 'visits.read': 'branch', 'visits.manage': 'team', 'sites.read': 'company' },
  sales_agent: { 'leads.read': 'own', 'leads.create': 'company', 'leads.update': 'own', 'follow_ups.read': 'own', 'follow_ups.manage': 'own', 'visits.read': 'own', 'visits.manage': 'own', 'sites.read': 'company' },
  finance_officer: { 'leads.read': 'company', 'follow_ups.read': 'own', 'follow_ups.manage': 'own', 'sites.read': 'company' },
  front_desk: { 'leads.read': 'own', 'leads.create': 'company', 'leads.update': 'own', 'leads.assign': 'branch', 'visits.read': 'branch', 'sites.read': 'company' },
};

export class SitesAndCustomerTracking1798554436487 implements MigrationInterface {
    name = 'SitesAndCustomerTracking1798554436487'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`CREATE TYPE "public"."floor_use" AS ENUM('homes', 'shops', 'parking', 'shared')`);
        await queryRunner.query(`CREATE TABLE "floors" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "company_id" uuid NOT NULL, "building_id" uuid NOT NULL, "number" integer NOT NULL, "label" character varying NOT NULL, "use" "public"."floor_use" NOT NULL DEFAULT 'homes', CONSTRAINT "PK_dae78234002afa84842d3a08ee0" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE INDEX "IDX_db361cbdaf4c6bd90139857268" ON "floors" ("company_id") `);
        await queryRunner.query(`CREATE UNIQUE INDEX "IDX_421e3b25b7f50950e4c7f20e7f" ON "floors" ("building_id", "number") `);
        await queryRunner.query(`CREATE TYPE "public"."site_kind" AS ENUM('building', 'compound')`);
        await queryRunner.query(`CREATE TYPE "public"."build_status" AS ENUM('planning', 'under_construction', 'completed')`);
        await queryRunner.query(`CREATE TABLE "sites" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "company_id" uuid NOT NULL, "name" character varying NOT NULL, "code" character varying NOT NULL, "kind" "public"."site_kind" NOT NULL, "status" "public"."build_status" NOT NULL DEFAULT 'planning', "city" character varying, "sub_city" character varying, "address" character varying, "land_area_m2" numeric(12,2), "expected_completion_on" date, "shared_areas" text array NOT NULL DEFAULT '{}', "description" text, "is_active" boolean NOT NULL DEFAULT true, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_4f5eccb1dfde10c9170502595a7" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE INDEX "IDX_d1a96b77bb904acd03988687af" ON "sites" ("company_id") `);
        await queryRunner.query(`CREATE UNIQUE INDEX "IDX_081ac6a70eb4428a755d7d2d31" ON "sites" ("company_id", "code") `);
        await queryRunner.query(`CREATE TABLE "buildings" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "company_id" uuid NOT NULL, "site_id" uuid NOT NULL, "name" character varying NOT NULL, "code" character varying NOT NULL, "floors_above" integer NOT NULL, "basements" integer NOT NULL DEFAULT '0', "status" "public"."build_status" NOT NULL DEFAULT 'planning', "completion_percent" smallint NOT NULL DEFAULT '0', "expected_completion_on" date, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "CHK_buildings_percent" CHECK ("completion_percent" BETWEEN 0 AND 100), CONSTRAINT "CHK_buildings_floors" CHECK ("floors_above" BETWEEN 0 AND 100 AND "basements" BETWEEN 0 AND 10), CONSTRAINT "PK_bc65c1acce268c383e41a69003a" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE INDEX "IDX_5eba2a0d7830341f2c8d0394d3" ON "buildings" ("company_id") `);
        await queryRunner.query(`CREATE UNIQUE INDEX "IDX_fa9b3b63dc3bf332e0330b42cd" ON "buildings" ("site_id", "code") `);
        await queryRunner.query(`CREATE TYPE "public"."unit_kind" AS ENUM('apartment', 'studio', 'duplex', 'penthouse', 'villa', 'townhouse', 'row_house', 'shop', 'office')`);
        await queryRunner.query(`CREATE TABLE "unit_types" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "company_id" uuid NOT NULL, "site_id" uuid NOT NULL, "name" character varying NOT NULL, "kind" "public"."unit_kind" NOT NULL DEFAULT 'apartment', "bedrooms" integer, "bathrooms" integer, "size_m2" numeric(10,2), "plot_area_m2" numeric(10,2), "storeys" integer, "price" numeric(14,2), "description" text, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_105c42fcf447c1da21fd20bcb85" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE INDEX "IDX_ae49e43945b675c796b1821904" ON "unit_types" ("company_id") `);
        await queryRunner.query(`CREATE UNIQUE INDEX "IDX_436a434014ffa0d90ed9081212" ON "unit_types" ("site_id", "name") `);
        await queryRunner.query(`CREATE TYPE "public"."unit_status" AS ENUM('available', 'reserved', 'sold', 'blocked')`);
        await queryRunner.query(`CREATE TABLE "units" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "company_id" uuid NOT NULL, "site_id" uuid NOT NULL, "building_id" uuid, "floor_id" uuid, "unit_type_id" uuid, "code" character varying NOT NULL, "kind" "public"."unit_kind" NOT NULL DEFAULT 'apartment', "bedrooms" integer, "bathrooms" integer, "size_m2" numeric(10,2), "plot_area_m2" numeric(10,2), "price" numeric(14,2), "status" "public"."unit_status" NOT NULL DEFAULT 'available', "notes" text, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_5a8f2f064919b587d93936cb223" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE INDEX "IDX_173b4aee6c28c4db7e929760d8" ON "units" ("building_id") `);
        await queryRunner.query(`CREATE INDEX "IDX_3a29ecc0286a631598cf1da432" ON "units" ("floor_id") `);
        await queryRunner.query(`CREATE INDEX "IDX_1e193f5ffdda908517e47d4e02" ON "units" ("unit_type_id") `);
        await queryRunner.query(`CREATE INDEX "IDX_165ea84e881629249a8933dc36" ON "units" ("company_id", "status") `);
        await queryRunner.query(`CREATE UNIQUE INDEX "IDX_bb37dec0abc9c1aa03f7285ce6" ON "units" ("site_id", "code") `);
        await queryRunner.query(`CREATE TABLE "site_members" ("site_id" uuid NOT NULL, "user_id" uuid NOT NULL, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_351b54569b403fe2fb040f115d3" PRIMARY KEY ("site_id", "user_id"))`);
        await queryRunner.query(`CREATE INDEX "IDX_25ee5c5706996ecae871e7bef0" ON "site_members" ("user_id") `);
        await queryRunner.query(`CREATE TYPE "public"."lead_stage" AS ENUM('new', 'contacted', 'site_visit', 'reserved', 'contract_signed', 'paying', 'handed_over', 'lost')`);
        await queryRunner.query(`CREATE TYPE "public"."lead_source" AS ENUM('field', 'referral', 'phone', 'walk_in', 'telegram', 'facebook', 'tiktok', 'website', 'billboard', 'expo', 'other')`);
        await queryRunner.query(`CREATE TYPE "public"."lead_priority" AS ENUM('hot', 'warm', 'cold')`);
        await queryRunner.query(`CREATE TYPE "public"."lead_lost_reason" AS ENUM('price', 'financing', 'location', 'bought_elsewhere', 'not_ready', 'unreachable', 'duplicate', 'other')`);
        await queryRunner.query(`CREATE TABLE "leads" ("company_id" uuid NOT NULL, "owner_user_id" uuid, "team_id" uuid, "branch_id" uuid, "id" uuid NOT NULL DEFAULT uuid_generate_v4(), "customer_id" uuid NOT NULL, "site_id" uuid, "building_id" uuid, "unit_id" uuid, "brought_in_by_id" uuid, "stage" "public"."lead_stage" NOT NULL DEFAULT 'new', "source" "public"."lead_source" NOT NULL DEFAULT 'field', "priority" "public"."lead_priority" NOT NULL DEFAULT 'warm', "budget" numeric(14,2), "bedrooms" integer, "preferred_area" character varying, "requirements" text, "referred_by" character varying, "expected_close_on" date, "lost_reason" "public"."lead_lost_reason", "stage_changed_at" TIMESTAMP WITH TIME ZONE NOT NULL, "first_contacted_at" TIMESTAMP WITH TIME ZONE, "last_contacted_at" TIMESTAMP WITH TIME ZONE, "last_activity_at" TIMESTAMP WITH TIME ZONE NOT NULL, "won_at" TIMESTAMP WITH TIME ZONE, "closed_at" TIMESTAMP WITH TIME ZONE, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "CHK_leads_lost_reason" CHECK (("stage" = 'lost') = ("lost_reason" IS NOT NULL)), CONSTRAINT "PK_cd102ed7a9a4ca7d4d8bfeba406" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE INDEX "IDX_1f14eab87273052d6a45373601" ON "leads" ("company_id") `);
        await queryRunner.query(`CREATE INDEX "IDX_a9cf4831fe470977849db2c97a" ON "leads" ("owner_user_id") `);
        await queryRunner.query(`CREATE INDEX "IDX_eb6d04405c71028eb189a2e43e" ON "leads" ("team_id") `);
        await queryRunner.query(`CREATE INDEX "IDX_1f077fc1a37d0ef752e0b8285f" ON "leads" ("branch_id") `);
        await queryRunner.query(`CREATE INDEX "IDX_16d9cef47004d4053b548d3017" ON "leads" ("customer_id") `);
        await queryRunner.query(`CREATE INDEX "IDX_94ebd4ae84155375c7f39058bd" ON "leads" ("site_id") `);
        await queryRunner.query(`CREATE INDEX "IDX_46373b1895ac68f99ed78c19ec" ON "leads" ("unit_id") `);
        await queryRunner.query(`CREATE INDEX "IDX_0e3aa57f44bf345fe717f3c596" ON "leads" ("brought_in_by_id") `);
        await queryRunner.query(`CREATE INDEX "IDX_fdd6944843eda3a6d4cf8fec33" ON "leads" ("last_activity_at") `);
        await queryRunner.query(`CREATE UNIQUE INDEX "UQ_leads_home_holder" ON "leads" ("unit_id") WHERE "stage" IN ('reserved', 'contract_signed', 'paying', 'handed_over')`);
        await queryRunner.query(`CREATE INDEX "IDX_114bfd09b6cfdec2ef59812e8a" ON "leads" ("company_id", "stage") `);
        await queryRunner.query(`CREATE TYPE "public"."visit_kind" AS ENUM('site', 'office', 'customer', 'virtual')`);
        await queryRunner.query(`CREATE TYPE "public"."visit_status" AS ENUM('scheduled', 'completed', 'no_show', 'cancelled')`);
        await queryRunner.query(`CREATE TABLE "visits" ("company_id" uuid NOT NULL, "owner_user_id" uuid, "team_id" uuid, "branch_id" uuid, "id" uuid NOT NULL DEFAULT uuid_generate_v4(), "customer_id" uuid NOT NULL, "lead_id" uuid, "site_id" uuid, "building_id" uuid, "unit_id" uuid, "kind" "public"."visit_kind" NOT NULL DEFAULT 'site', "status" "public"."visit_status" NOT NULL DEFAULT 'scheduled', "scheduled_at" TIMESTAMP WITH TIME ZONE NOT NULL, "duration_minutes" integer NOT NULL DEFAULT '60', "meeting_point" character varying, "notes" text, "party_size" integer, "interest" smallint, "feedback" text, "rescheduled_count" integer NOT NULL DEFAULT '0', "closed_at" TIMESTAMP WITH TIME ZONE, "created_by_id" uuid, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "CHK_visits_duration" CHECK ("duration_minutes" BETWEEN 5 AND 1440), CONSTRAINT "CHK_visits_interest" CHECK ("interest" IS NULL OR "interest" BETWEEN 1 AND 5), CONSTRAINT "PK_0b0b322289a41015c6ea4e8bf30" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE INDEX "IDX_fa4dbf8d80e7fea535367cd94e" ON "visits" ("company_id") `);
        await queryRunner.query(`CREATE INDEX "IDX_70b2ed45815f6b614fc519ae9d" ON "visits" ("owner_user_id") `);
        await queryRunner.query(`CREATE INDEX "IDX_d3f83a3b8de6550f8bcdf6eaea" ON "visits" ("team_id") `);
        await queryRunner.query(`CREATE INDEX "IDX_6d2458857f6b0fb3307937eab7" ON "visits" ("branch_id") `);
        await queryRunner.query(`CREATE INDEX "IDX_b88a2340a967b0c834f225609c" ON "visits" ("customer_id") `);
        await queryRunner.query(`CREATE INDEX "IDX_bfe7705c583c45fcf8a1d27edd" ON "visits" ("lead_id") `);
        await queryRunner.query(`CREATE INDEX "IDX_800ccf96351faf5f015fde2a7d" ON "visits" ("site_id") `);
        await queryRunner.query(`CREATE INDEX "IDX_c8435338e6f31d9f673512e113" ON "visits" ("unit_id") `);
        await queryRunner.query(`CREATE INDEX "IDX_d3e08f8de6ad2294566670e16c" ON "visits" ("owner_user_id", "scheduled_at") `);
        await queryRunner.query(`CREATE INDEX "IDX_99bdd76d248cb738b1e587e8fb" ON "visits" ("company_id", "status", "scheduled_at") `);
        await queryRunner.query(`CREATE TYPE "public"."follow_up_type" AS ENUM('call', 'message', 'meeting', 'send_info', 'paperwork', 'other')`);
        await queryRunner.query(`CREATE TYPE "public"."follow_up_status" AS ENUM('open', 'done', 'cancelled')`);
        await queryRunner.query(`CREATE TABLE "follow_ups" ("company_id" uuid NOT NULL, "owner_user_id" uuid, "team_id" uuid, "branch_id" uuid, "id" uuid NOT NULL DEFAULT uuid_generate_v4(), "customer_id" uuid NOT NULL, "lead_id" uuid, "type" "public"."follow_up_type" NOT NULL DEFAULT 'call', "title" character varying NOT NULL, "notes" text, "due_at" TIMESTAMP WITH TIME ZONE NOT NULL, "important" boolean NOT NULL DEFAULT false, "status" "public"."follow_up_status" NOT NULL DEFAULT 'open', "result" text, "closed_at" TIMESTAMP WITH TIME ZONE, "closed_by_id" uuid, "created_by_id" uuid, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_d510aabdff2ec7fdc67a1092157" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE INDEX "IDX_67cb35176a17af78cc6ad4de73" ON "follow_ups" ("company_id") `);
        await queryRunner.query(`CREATE INDEX "IDX_2ae67965ed298872a88598c4df" ON "follow_ups" ("owner_user_id") `);
        await queryRunner.query(`CREATE INDEX "IDX_ecab4382a8f74f7d561194b7f3" ON "follow_ups" ("team_id") `);
        await queryRunner.query(`CREATE INDEX "IDX_0bef4769f1d0dc7a1c0564c2d5" ON "follow_ups" ("branch_id") `);
        await queryRunner.query(`CREATE INDEX "IDX_98b3f566a978ce9c06495c5a1a" ON "follow_ups" ("customer_id") `);
        await queryRunner.query(`CREATE INDEX "IDX_2dde8f78f85193994c0f3f6ce6" ON "follow_ups" ("lead_id") `);
        await queryRunner.query(`CREATE INDEX "IDX_1b9806482dbc82d8ecd49a8815" ON "follow_ups" ("company_id", "status", "due_at") `);
        await queryRunner.query(`CREATE TYPE "public"."customer_activity_type" AS ENUM('note', 'call', 'sms', 'telegram', 'whatsapp', 'email', 'meeting', 'lead_created', 'stage_change', 'assigned', 'follow_up', 'visit')`);
        await queryRunner.query(`CREATE TYPE "public"."contact_direction" AS ENUM('outbound', 'inbound')`);
        await queryRunner.query(`CREATE TYPE "public"."contact_outcome" AS ENUM('reached', 'no_answer', 'call_back', 'wrong_number')`);
        await queryRunner.query(`CREATE TABLE "customer_activities" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "company_id" uuid NOT NULL, "customer_id" uuid NOT NULL, "lead_id" uuid, "user_id" uuid, "type" "public"."customer_activity_type" NOT NULL, "direction" "public"."contact_direction", "outcome" "public"."contact_outcome", "body" text NOT NULL, "meta" jsonb, "occurred_at" TIMESTAMP WITH TIME ZONE NOT NULL, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_359c4a3763df0f71a998ae7cdf6" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE INDEX "IDX_358caca81baf145d04693fe40b" ON "customer_activities" ("company_id", "user_id", "occurred_at") `);
        await queryRunner.query(`CREATE INDEX "IDX_0ece08fe28c3dfffcc4170e8f0" ON "customer_activities" ("lead_id", "occurred_at") `);
        await queryRunner.query(`CREATE INDEX "IDX_d568271428f5df44f8f0146dce" ON "customer_activities" ("customer_id", "occurred_at") `);
        await queryRunner.query(`ALTER TABLE "companies" ALTER COLUMN "settings" SET DEFAULT '{"defaultLanguage":"en","calendar":"gregorian","currency":"ETB","inviteExpiryDays":7,"maxFailedLogins":5,"lockoutMinutes":15,"staleLeadDays":7}'`);
        await queryRunner.query(`ALTER TABLE "floors" ADD CONSTRAINT "FK_ef686df3438847ceee740cf038c" FOREIGN KEY ("building_id") REFERENCES "buildings"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "buildings" ADD CONSTRAINT "FK_27b2a341d0991054917b33aac73" FOREIGN KEY ("site_id") REFERENCES "sites"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "unit_types" ADD CONSTRAINT "FK_73a2f3d90705e642fef01274dd9" FOREIGN KEY ("site_id") REFERENCES "sites"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "units" ADD CONSTRAINT "FK_2e1f4c47dcaa5ff0cb28211963b" FOREIGN KEY ("site_id") REFERENCES "sites"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "units" ADD CONSTRAINT "FK_173b4aee6c28c4db7e929760d80" FOREIGN KEY ("building_id") REFERENCES "buildings"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "units" ADD CONSTRAINT "FK_3a29ecc0286a631598cf1da432d" FOREIGN KEY ("floor_id") REFERENCES "floors"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "units" ADD CONSTRAINT "FK_1e193f5ffdda908517e47d4e021" FOREIGN KEY ("unit_type_id") REFERENCES "unit_types"("id") ON DELETE SET NULL ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "site_members" ADD CONSTRAINT "FK_2ed303ea42ac7a43876364c0b38" FOREIGN KEY ("site_id") REFERENCES "sites"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "site_members" ADD CONSTRAINT "FK_25ee5c5706996ecae871e7bef0a" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "leads" ADD CONSTRAINT "FK_16d9cef47004d4053b548d3017a" FOREIGN KEY ("customer_id") REFERENCES "customers"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "leads" ADD CONSTRAINT "FK_94ebd4ae84155375c7f39058bd6" FOREIGN KEY ("site_id") REFERENCES "sites"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "leads" ADD CONSTRAINT "FK_1cd1de678b00c6ea597631e6591" FOREIGN KEY ("building_id") REFERENCES "buildings"("id") ON DELETE SET NULL ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "leads" ADD CONSTRAINT "FK_46373b1895ac68f99ed78c19ecd" FOREIGN KEY ("unit_id") REFERENCES "units"("id") ON DELETE SET NULL ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "visits" ADD CONSTRAINT "FK_b88a2340a967b0c834f225609c0" FOREIGN KEY ("customer_id") REFERENCES "customers"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "visits" ADD CONSTRAINT "FK_bfe7705c583c45fcf8a1d27edd1" FOREIGN KEY ("lead_id") REFERENCES "leads"("id") ON DELETE SET NULL ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "visits" ADD CONSTRAINT "FK_800ccf96351faf5f015fde2a7de" FOREIGN KEY ("site_id") REFERENCES "sites"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "visits" ADD CONSTRAINT "FK_9b3cc8f17ccfbe94c0b3ce4a8b5" FOREIGN KEY ("building_id") REFERENCES "buildings"("id") ON DELETE SET NULL ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "visits" ADD CONSTRAINT "FK_c8435338e6f31d9f673512e1130" FOREIGN KEY ("unit_id") REFERENCES "units"("id") ON DELETE SET NULL ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "follow_ups" ADD CONSTRAINT "FK_98b3f566a978ce9c06495c5a1ac" FOREIGN KEY ("customer_id") REFERENCES "customers"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "follow_ups" ADD CONSTRAINT "FK_2dde8f78f85193994c0f3f6ce68" FOREIGN KEY ("lead_id") REFERENCES "leads"("id") ON DELETE SET NULL ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "customer_activities" ADD CONSTRAINT "FK_77282126d9f9d8c12c17513a268" FOREIGN KEY ("customer_id") REFERENCES "customers"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "customer_activities" ADD CONSTRAINT "FK_124ed70413b498476c1261c860c" FOREIGN KEY ("lead_id") REFERENCES "leads"("id") ON DELETE SET NULL ON UPDATE NO ACTION`);

        // Existing companies: add the new permissions to their built-in roles. A role that was
        // edited keeps its other permissions. Custom roles are left for the company to decide.
        for (const [key, grants] of Object.entries(GRANTS)) {
            await queryRunner.query(`UPDATE "roles" SET "permissions" = $1::jsonb || "permissions" WHERE "is_system" AND "key" = $2`, [JSON.stringify(grants), key]);
        }
        await queryRunner.query(`UPDATE "companies" SET "settings" = '{"staleLeadDays": 7}'::jsonb || "settings"`);

        // Put Ethiopian phone numbers in one form (+251...), so customers can be found by phone.
        await queryRunner.query(`UPDATE "customers" SET "phone" = regexp_replace(regexp_replace("phone", '[\\s().-]', '', 'g'), '^(\\+|00)?(251)?0?', '+251')
            WHERE regexp_replace("phone", '[\\s().-]', '', 'g') ~ '^((\\+|00)?2510?|0)[1-9][0-9]{8}$'`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        for (const [key, grants] of Object.entries(GRANTS)) {
            await queryRunner.query(`UPDATE "roles" SET "permissions" = "permissions" - $1::text[] WHERE "is_system" AND "key" = $2`, [Object.keys(grants), key]);
        }
        await queryRunner.query(`UPDATE "companies" SET "settings" = "settings" - 'staleLeadDays'`);
        await queryRunner.query(`ALTER TABLE "customer_activities" DROP CONSTRAINT "FK_124ed70413b498476c1261c860c"`);
        await queryRunner.query(`ALTER TABLE "customer_activities" DROP CONSTRAINT "FK_77282126d9f9d8c12c17513a268"`);
        await queryRunner.query(`ALTER TABLE "follow_ups" DROP CONSTRAINT "FK_2dde8f78f85193994c0f3f6ce68"`);
        await queryRunner.query(`ALTER TABLE "follow_ups" DROP CONSTRAINT "FK_98b3f566a978ce9c06495c5a1ac"`);
        await queryRunner.query(`ALTER TABLE "visits" DROP CONSTRAINT "FK_c8435338e6f31d9f673512e1130"`);
        await queryRunner.query(`ALTER TABLE "visits" DROP CONSTRAINT "FK_9b3cc8f17ccfbe94c0b3ce4a8b5"`);
        await queryRunner.query(`ALTER TABLE "visits" DROP CONSTRAINT "FK_800ccf96351faf5f015fde2a7de"`);
        await queryRunner.query(`ALTER TABLE "visits" DROP CONSTRAINT "FK_bfe7705c583c45fcf8a1d27edd1"`);
        await queryRunner.query(`ALTER TABLE "visits" DROP CONSTRAINT "FK_b88a2340a967b0c834f225609c0"`);
        await queryRunner.query(`ALTER TABLE "leads" DROP CONSTRAINT "FK_46373b1895ac68f99ed78c19ecd"`);
        await queryRunner.query(`ALTER TABLE "leads" DROP CONSTRAINT "FK_1cd1de678b00c6ea597631e6591"`);
        await queryRunner.query(`ALTER TABLE "leads" DROP CONSTRAINT "FK_94ebd4ae84155375c7f39058bd6"`);
        await queryRunner.query(`ALTER TABLE "leads" DROP CONSTRAINT "FK_16d9cef47004d4053b548d3017a"`);
        await queryRunner.query(`ALTER TABLE "site_members" DROP CONSTRAINT "FK_25ee5c5706996ecae871e7bef0a"`);
        await queryRunner.query(`ALTER TABLE "site_members" DROP CONSTRAINT "FK_2ed303ea42ac7a43876364c0b38"`);
        await queryRunner.query(`ALTER TABLE "units" DROP CONSTRAINT "FK_1e193f5ffdda908517e47d4e021"`);
        await queryRunner.query(`ALTER TABLE "units" DROP CONSTRAINT "FK_3a29ecc0286a631598cf1da432d"`);
        await queryRunner.query(`ALTER TABLE "units" DROP CONSTRAINT "FK_173b4aee6c28c4db7e929760d80"`);
        await queryRunner.query(`ALTER TABLE "units" DROP CONSTRAINT "FK_2e1f4c47dcaa5ff0cb28211963b"`);
        await queryRunner.query(`ALTER TABLE "unit_types" DROP CONSTRAINT "FK_73a2f3d90705e642fef01274dd9"`);
        await queryRunner.query(`ALTER TABLE "buildings" DROP CONSTRAINT "FK_27b2a341d0991054917b33aac73"`);
        await queryRunner.query(`ALTER TABLE "floors" DROP CONSTRAINT "FK_ef686df3438847ceee740cf038c"`);
        await queryRunner.query(`ALTER TABLE "companies" ALTER COLUMN "settings" SET DEFAULT '{"calendar": "gregorian", "currency": "ETB", "lockoutMinutes": 15, "defaultLanguage": "en", "maxFailedLogins": 5, "inviteExpiryDays": 7}'`);
        await queryRunner.query(`DROP INDEX "public"."IDX_d568271428f5df44f8f0146dce"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_0ece08fe28c3dfffcc4170e8f0"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_358caca81baf145d04693fe40b"`);
        await queryRunner.query(`DROP TABLE "customer_activities"`);
        await queryRunner.query(`DROP TYPE "public"."contact_outcome"`);
        await queryRunner.query(`DROP TYPE "public"."contact_direction"`);
        await queryRunner.query(`DROP TYPE "public"."customer_activity_type"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_1b9806482dbc82d8ecd49a8815"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_2dde8f78f85193994c0f3f6ce6"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_98b3f566a978ce9c06495c5a1a"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_0bef4769f1d0dc7a1c0564c2d5"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_ecab4382a8f74f7d561194b7f3"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_2ae67965ed298872a88598c4df"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_67cb35176a17af78cc6ad4de73"`);
        await queryRunner.query(`DROP TABLE "follow_ups"`);
        await queryRunner.query(`DROP TYPE "public"."follow_up_status"`);
        await queryRunner.query(`DROP TYPE "public"."follow_up_type"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_99bdd76d248cb738b1e587e8fb"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_d3e08f8de6ad2294566670e16c"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_c8435338e6f31d9f673512e113"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_800ccf96351faf5f015fde2a7d"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_bfe7705c583c45fcf8a1d27edd"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_b88a2340a967b0c834f225609c"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_6d2458857f6b0fb3307937eab7"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_d3f83a3b8de6550f8bcdf6eaea"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_70b2ed45815f6b614fc519ae9d"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_fa4dbf8d80e7fea535367cd94e"`);
        await queryRunner.query(`DROP TABLE "visits"`);
        await queryRunner.query(`DROP TYPE "public"."visit_status"`);
        await queryRunner.query(`DROP TYPE "public"."visit_kind"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_114bfd09b6cfdec2ef59812e8a"`);
        await queryRunner.query(`DROP INDEX "public"."UQ_leads_home_holder"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_fdd6944843eda3a6d4cf8fec33"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_0e3aa57f44bf345fe717f3c596"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_46373b1895ac68f99ed78c19ec"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_94ebd4ae84155375c7f39058bd"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_16d9cef47004d4053b548d3017"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_1f077fc1a37d0ef752e0b8285f"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_eb6d04405c71028eb189a2e43e"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_a9cf4831fe470977849db2c97a"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_1f14eab87273052d6a45373601"`);
        await queryRunner.query(`DROP TABLE "leads"`);
        await queryRunner.query(`DROP TYPE "public"."lead_lost_reason"`);
        await queryRunner.query(`DROP TYPE "public"."lead_priority"`);
        await queryRunner.query(`DROP TYPE "public"."lead_source"`);
        await queryRunner.query(`DROP TYPE "public"."lead_stage"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_25ee5c5706996ecae871e7bef0"`);
        await queryRunner.query(`DROP TABLE "site_members"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_bb37dec0abc9c1aa03f7285ce6"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_165ea84e881629249a8933dc36"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_1e193f5ffdda908517e47d4e02"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_3a29ecc0286a631598cf1da432"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_173b4aee6c28c4db7e929760d8"`);
        await queryRunner.query(`DROP TABLE "units"`);
        await queryRunner.query(`DROP TYPE "public"."unit_status"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_436a434014ffa0d90ed9081212"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_ae49e43945b675c796b1821904"`);
        await queryRunner.query(`DROP TABLE "unit_types"`);
        await queryRunner.query(`DROP TYPE "public"."unit_kind"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_fa9b3b63dc3bf332e0330b42cd"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_5eba2a0d7830341f2c8d0394d3"`);
        await queryRunner.query(`DROP TABLE "buildings"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_081ac6a70eb4428a755d7d2d31"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_d1a96b77bb904acd03988687af"`);
        await queryRunner.query(`DROP TABLE "sites"`);
        await queryRunner.query(`DROP TYPE "public"."build_status"`);
        await queryRunner.query(`DROP TYPE "public"."site_kind"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_421e3b25b7f50950e4c7f20e7f"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_db361cbdaf4c6bd90139857268"`);
        await queryRunner.query(`DROP TABLE "floors"`);
        await queryRunner.query(`DROP TYPE "public"."floor_use"`);
    }

}
