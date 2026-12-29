import { MigrationInterface, QueryRunner } from 'typeorm';

// Real Estate Sky is for selling homes: equipment sales and rentals are gone.
// Deletes every equipment sale. Rentals are mapped to the closest sales value:
// rented properties become reserved, tenants buyers and landlords sellers.
export class RemoveEquipmentAndRentals1798551000000 implements MigrationInterface {
  name = 'RemoveEquipmentAndRentals1798551000000';

  public async up(q: QueryRunner): Promise<void> {
    await q.query(`DROP TABLE "equipment_sales"`);
    await q.query(`DROP TYPE "equipment_sale_status"`);
    await q.query(`UPDATE "roles" SET "permissions" = "permissions" - ARRAY['equipment_sales.read', 'equipment_sales.create', 'equipment_sales.update', 'equipment_sales.delete']`);

    await this.changeEnum(q, 'properties', 'status', 'property_status', ['available', 'reserved', 'sold'], 'available', { rented: 'reserved' });
    await this.changeEnum(q, 'customers', 'type', 'customer_type', ['buyer', 'seller'], 'buyer', { tenant: 'buyer', landlord: 'seller' });
  }

  // Brings the structure back. The deleted sales and the old rental values are not restored.
  public async down(q: QueryRunner): Promise<void> {
    await this.changeEnum(q, 'customers', 'type', 'customer_type', ['buyer', 'seller', 'tenant', 'landlord'], 'buyer');
    await this.changeEnum(q, 'properties', 'status', 'property_status', ['available', 'reserved', 'sold', 'rented'], 'available');
    await q.query(`CREATE TYPE "equipment_sale_status" AS ENUM('pending', 'paid', 'delivered', 'cancelled')`);
    await q.query(
      `CREATE TABLE "equipment_sales" ("company_id" uuid NOT NULL, "owner_user_id" uuid, "team_id" uuid, "branch_id" uuid, "id" uuid NOT NULL DEFAULT uuid_generate_v4(), "item_name" character varying NOT NULL, "quantity" integer NOT NULL DEFAULT '1', "unit_price" numeric(14,2) NOT NULL, "sale_date" date NOT NULL, "status" "equipment_sale_status" NOT NULL DEFAULT 'pending', "customer_id" uuid NOT NULL, "property_id" uuid, "notes" text, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_a237aa3edc542db708022ec0dc3" PRIMARY KEY ("id"))`,
    );
    await q.query(`CREATE INDEX "IDX_b2c4be63e1570297fb24642d34" ON "equipment_sales" ("company_id")`);
    await q.query(`CREATE INDEX "IDX_db2ab8fd1c6215542b41a9d975" ON "equipment_sales" ("owner_user_id")`);
    await q.query(`CREATE INDEX "IDX_31564248cace1f41acb445fe87" ON "equipment_sales" ("team_id")`);
    await q.query(`CREATE INDEX "IDX_9d9ae0a3758e78d7c6efc1b43f" ON "equipment_sales" ("branch_id")`);
    await q.query(`ALTER TABLE "equipment_sales" ADD CONSTRAINT "FK_f94cb38637fa9b3c4184e6880a4" FOREIGN KEY ("customer_id") REFERENCES "customers"("id") ON DELETE RESTRICT`);
    await q.query(`ALTER TABLE "equipment_sales" ADD CONSTRAINT "FK_3c48ce2432212a76550d4f27da2" FOREIGN KEY ("property_id") REFERENCES "properties"("id") ON DELETE SET NULL`);
  }

  // PostgreSQL can't drop enum values, so the type is rebuilt and old values are mapped.
  private async changeEnum(q: QueryRunner, table: string, column: string, type: string, values: string[], fallback: string, map: Record<string, string> = {}) {
    const cases = Object.entries(map).map(([from, to]) => `WHEN '${from}' THEN '${to}'`).join(' ');
    const using = cases ? `(CASE "${column}"::text ${cases} ELSE "${column}"::text END)` : `"${column}"::text`;
    await q.query(`ALTER TYPE "${type}" RENAME TO "${type}_old"`);
    await q.query(`CREATE TYPE "${type}" AS ENUM(${values.map((v) => `'${v}'`).join(', ')})`);
    await q.query(`ALTER TABLE "${table}" ALTER COLUMN "${column}" DROP DEFAULT`);
    await q.query(`ALTER TABLE "${table}" ALTER COLUMN "${column}" TYPE "${type}" USING ${using}::"${type}"`);
    await q.query(`ALTER TABLE "${table}" ALTER COLUMN "${column}" SET DEFAULT '${fallback}'`);
    await q.query(`DROP TYPE "${type}_old"`);
  }
}
