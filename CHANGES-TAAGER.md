# Taager integration

## Phase 1: catalog sync
- `lib/taager.ts`. Owner-only API: `GET /api/taager`, `PATCH /api/taager {enabled}`, `POST /api/taager/sync {dryRun}`, `POST /api/taager/probe`.
- Only products with a row in `taager_links` are ever updated. Hand-made products have no link row and are never touched.
- New Taager products are inserted hidden (`active = 0`, no category). The selling price is never changed by sync. A product is hidden if its price falls below cost.
- Sync does nothing unless the owner switches it on (dashboard > Taager). Dry run never writes products.
- If auth fails or the response shape is unexpected, it logs a clear message and changes nothing.
- Key: `TAAGER_API_KEY` env var only (Vercel). Never stored in the DB.

## Phase 2: order submission (OFF)
- `lib/taager-orders.ts`. `TAAGER_ORDERS_ENABLED` must be `true`. Not wired into checkout.
- `POST /api/taager/orders/:orderId {dryRun}` (owner only). Defaults to dry run, which returns the payload and sends nothing.
- Customer data sent: name, phone, address, governorate, note. Only for orders made entirely of Taager products.
- Province naming and auth for the order call are unconfirmed.

## Migrations
No column is added to `products`. The link between a product and Taager lives in `taager_links(product_id, taager_id, taager_cost_cents, synced_at)`. Tables `taager_links`, `taager_sync_log`, `taager_orders` are plain `CREATE TABLE IF NOT EXISTS` in the normal SCHEMA batch (no foreign keys, so nothing locks products/orders). `scripts/migrate-taager.mjs` is an optional manual alternative. If the tables are missing the Taager page says so and sync stays off.
`lib/db.ts`: the runtime pool now has a statement/query timeout and the init lock has a 10s lock_timeout, so a stuck query errors instead of hanging.
