# Taager integration

## Phase 1: catalog sync
- `lib/taager.ts`. Owner-only API: `GET /api/taager`, `PATCH /api/taager {enabled}`, `POST /api/taager/sync {dryRun}`, `POST /api/taager/probe`.
- Only rows with `products.source = 'taager'` are ever updated. Hand-made products (`source IS NULL`) are never touched.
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
Adds products columns `source, taager_id, taager_cost_cents, taager_synced_at`, a unique index on `taager_id`, and tables `taager_sync_log`, `taager_orders`.
