/**
 * Migrations آمنة: بتضيف أعمدة اختيارية بس، ومبتمسحش ولا بتغيّر أي بيانات موجودة.
 * بتتنفذ في كل تشغيل، وتتخطى أي عمود موجود بالفعل (idempotent).
 */
export type MigrationDriver = {
  /** هل العمود موجود في الجدول؟ */
  hasColumn: (table: string, column: string) => Promise<boolean>
  /** تنفيذ DDL */
  exec: (sql: string) => Promise<void>
}

export const COLUMN_MIGRATIONS: Array<{ table: string; column: string; ddl: string }> = [
  // مواصفات المنتج (كلها اختيارية)
  { table: 'products', column: 'battery', ddl: 'TEXT' },
  { table: 'products', column: 'warranty', ddl: 'TEXT' },
  { table: 'products', column: 'box_contents', ddl: 'TEXT' },
  // مدة التوصيل المتوقعة لكل محافظة بالأيام (اختيارية)
  { table: 'zones', column: 'delivery_days_min', ddl: 'INTEGER' },
  { table: 'zones', column: 'delivery_days_max', ddl: 'INTEGER' },
  // حجز المخزون: كمية محجوزة مؤقتًا لكل منتج + حالة الحجز لكل طلب
  { table: 'products', column: 'reserved', ddl: 'INTEGER NOT NULL DEFAULT 0' },
  { table: 'orders', column: 'reserved_until', ddl: 'TEXT' },
  { table: 'orders', column: 'stock_state', ddl: "TEXT NOT NULL DEFAULT 'committed'" },
  { table: 'orders', column: 'cancel_reason', ddl: 'TEXT' },
]

/** Idempotent extra DDL that depends on the columns above (runs after them). */
/** Kept empty on purpose: Taager uses its own tables (scripts/migrate-taager.mjs). Nothing here may touch the products table. */
export const EXTRA_MIGRATIONS: string[] = []

export async function runColumnMigrations(driver: MigrationDriver) {
  for (const item of COLUMN_MIGRATIONS) {
    if (await driver.hasColumn(item.table, item.column)) continue
    await driver.exec(`ALTER TABLE ${item.table} ADD COLUMN ${item.column} ${item.ddl}`)
  }
  for (const sql of EXTRA_MIGRATIONS) await driver.exec(sql)
}
