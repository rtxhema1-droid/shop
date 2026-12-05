import { getDb, makeId, nowIso, tx, type Db } from '@/lib/db'
import { ApiError } from '@/lib/errors'

/**
 * Taager catalog sync (Phase 1).
 *
 * Safety rules:
 *  - Only rows with products.source = 'taager' are ever updated. Hand-made products (source IS NULL) are never touched.
 *  - Nothing runs unless the owner switched the integration ON and TAAGER_API_KEY is set (server env only, never stored in the DB).
 *  - Taager's API is undocumented. Auth and response shape are handled defensively: on any surprise we log and change nothing.
 *  - New Taager products are created HIDDEN (active = 0) so the owner sets the selling price and publishes them.
 */

const KEY_ENABLED = 'taager_sync_enabled'
const KEY_LAST = 'taager_last_sync'
const DEFAULT_BASE = 'https://woocommerce-api-gw.api.taager.com'
const MAX_PAGES = 40
const PAGE_SIZE = 50
const MAX_PRODUCTS = 1000
/** Taager only exposes "available or not". When available and local stock is 0 we show this many in stock. */
const AVAILABLE_STOCK = Number(process.env.TAAGER_AVAILABLE_STOCK || 10)

export type TaagerProduct = {
  taagerId: string
  name: string
  costCents: number
  available: boolean
  imageUrl: string | null
  description: string
}

export type SyncReport = {
  ok: boolean
  dryRun: boolean
  fetched: number
  created: number
  updated: number
  unchanged: number
  deactivated: number
  skipped: number
  warnings: string[]
  error?: string
  at: string
}

export const taagerConfigured = () => Boolean(process.env.TAAGER_API_KEY)
const baseUrl = () => (process.env.TAAGER_API_BASE || DEFAULT_BASE).replace(/\/+$/, '')

function authHeaders(): Record<string, string> {
  const key = process.env.TAAGER_API_KEY || ''
  const scheme = (process.env.TAAGER_AUTH_SCHEME || 'bearer').toLowerCase()
  const headers: Record<string, string> = { Accept: 'application/json', country: process.env.TAAGER_COUNTRY || 'EGY' }
  if (scheme === 'x-api-key') headers['x-api-key'] = key
  else if (scheme === 'apikey') headers.apikey = key
  else if (scheme === 'basic') headers.Authorization = `Basic ${Buffer.from(key).toString('base64')}`
  else headers.Authorization = `Bearer ${key}`
  return headers
}

/** One GET with a timeout. Never logs the key or full response bodies. */
export async function taagerGet(path: string, query: Record<string, string> = {}) {
  if (!taagerConfigured()) throw new ApiError(400, 'TAAGER_API_KEY مش متضبط في Vercel')
  const url = new URL(baseUrl() + path)
  for (const [k, v] of Object.entries(query)) url.searchParams.set(k, v)
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 20_000)
  try {
    const response = await fetch(url, { headers: authHeaders(), signal: controller.signal, cache: 'no-store' })
    const text = await response.text()
    let body: unknown = null
    try { body = JSON.parse(text) } catch { /* not json */ }
    return { status: response.status, ok: response.ok, body, snippet: text.slice(0, 200).replace(/\s+/g, ' ') }
  } finally {
    clearTimeout(timer)
  }
}

import { ApiError } from '@/lib/errors'

/**
 * Taager catalog sync (Phase 1).
 *
 * Safety rules:
 *  - Only products listed in taager_links are ever updated. Hand-made products have no link row and are never touched.
 *  - The link lives in its own table (created by scripts/migrate-taager.mjs). The products table is never altered. If the table is missing the feature stays off.
 *  - Nothing runs unless the owner switched the integration ON and TAAGER_API_KEY is set (server env only, never stored in the DB).
 *  - Taager's API is undocumented. Auth and response shape are handled defensively: on any surprise we log and change nothing.
 *  - New Taager products are created HIDDEN (active = 0) so the owner sets the selling price and publishes them.
 */

const KEY_ENABLED = 'taager_sync_enabled'
const KEY_LAST = 'taager_last_sync'
const DEFAULT_BASE = 'https://woocommerce-api-gw.api.taager.com'
const MAX_PAGES = 40
const PAGE_SIZE = 50
const MAX_PRODUCTS = 1000
/** Taager only exposes "available or not". When available and local stock is 0 we show this many in stock. */
const AVAILABLE_STOCK = Number(process.env.TAAGER_AVAILABLE_STOCK || 10)

/** True when an error means the taager_* tables were not created yet. */
export function isMissingTaagerTable(error: unknown) {
  const e = error as { code?: string; message?: string } | null
  return Boolean(e && (e.code === '42P01' || /taager_(links|orders|sync_log)/.test(String(e.message)) && /does not exist|no such table/i.test(String(e.message))))
}
const SCHEMA_MISSING = 'جداول تاجر لسه ما اتجهزتش. شغّل scripts/migrate-taager.mjs الأول. المزامنة فاضلة مقفولة.'

export type TaagerProduct = {
  taagerId: string
  name: string
  costCents: number
  available: boolean
  imageUrl: string | null
  description: string
}

export type SyncReport = {
  ok: boolean
  dryRun: boolean
  fetched: number
  created: number
  updated: number
  unchanged: number
  deactivated: number
  skipped: number
  warnings: string[]
  error?: string
  at: string
}

export const taagerConfigured = () => Boolean(process.env.TAAGER_API_KEY)
const baseUrl = () => (process.env.TAAGER_API_BASE || DEFAULT_BASE).replace(/\/+$/, '')

function authHeaders(): Record<string, string> {
  const key = process.env.TAAGER_API_KEY || ''
  const scheme = (process.env.TAAGER_AUTH_SCHEME || 'bearer').toLowerCase()
  const headers: Record<string, string> = { Accept: 'application/json', country: process.env.TAAGER_COUNTRY || 'EGY' }
  if (scheme === 'x-api-key') headers['x-api-key'] = key
  else if (scheme === 'apikey') headers.apikey = key
  else if (scheme === 'basic') headers.Authorization = `Basic ${Buffer.from(key).toString('base64')}`
  else headers.Authorization = `Bearer ${key}`
  return headers
}

/** One GET with a timeout. Never logs the key or full response bodies. */
export async function taagerGet(path: string, query: Record<string, string> = {}) {
  if (!taagerConfigured()) throw new ApiError(400, 'TAAGER_API_KEY مش متضبط في Vercel')
  const url = new URL(baseUrl() + path)
  for (const [k, v] of Object.entries(query)) url.searchParams.set(k, v)
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 20_000)
  try {
    const response = await fetch(url, { headers: authHeaders(), signal: controller.signal, cache: 'no-store' })
    const text = await response.text()
    let body: unknown = null
    try { body = JSON.parse(text) } catch { /* not json */ }
    return { status: response.status, ok: response.ok, body, snippet: text.slice(0, 200).replace(/\s+/g, ' ') }
  } finally {
    clearTimeout(timer)
  }
}

/** One POST with a timeout (used only by order submission). */
export async function taagerHttpPostImpl(path: string, payload: unknown) {
  if (!taagerConfigured()) throw new ApiError(400, 'TAAGER_API_KEY مش متضبط في Vercel')
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 30_000)
  try {
    const response = await fetch(baseUrl() + path, { method: 'POST', headers: { ...authHeaders(), 'Content-Type': 'application/json' }, body: JSON.stringify(payload), signal: controller.signal, cache: 'no-store' })
    const text = await response.text()
    let body: unknown = null
    try { body = JSON.parse(text) } catch { /* not json */ }
    return { status: response.status, ok: response.ok, body, snippet: text.slice(0, 200).replace(/\s+/g, ' ') }
  } finally {
    clearTimeout(timer)
  }
}

const asRecord = (value: unknown): Record<string, unknown> | null => (value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : null)
const pick = (obj: Record<string, unknown>, keys: string[]) => keys.map((k) => obj[k]).find((v) => v !== undefined && v !== null && v !== '')

/** Finds the product array in a few plausible response shapes. */
export function extractList(body: unknown): unknown[] | null {
  if (Array.isArray(body)) return body
  const root = asRecord(body)
  if (!root) return null
  for (const key of ['data', 'products', 'items', 'results']) {
    const value = root[key]
    if (Array.isArray(value)) return value
    const nested = asRecord(value)
    if (nested) for (const inner of ['products', 'items', 'results', 'data']) if (Array.isArray(nested[inner])) return nested[inner] as unknown[]
  }
  return null
}

export function normalizeProduct(raw: unknown): TaagerProduct | null {
  const item = asRecord(raw)
  if (!item) return null
  const id = pick(item, ['prodID', 'productId', 'productID', 'id', '_id'])
  const name = pick(item, ['productName', 'name', 'title'])
  const price = Number(pick(item, ['productPrice', 'price', 'sellingPrice']))
  if (id === undefined || typeof name !== 'string' || !name.trim() || !Number.isFinite(price) || price < 0) return null
  const picture = pick(item, ['productPicture', 'image', 'imageUrl', 'picture'])
  const gallery = item.gallery_images
  const image = typeof picture === 'string' ? picture : Array.isArray(gallery) && typeof gallery[0] === 'string' ? gallery[0] : null
  const available = pick(item, ['isProductAvailableToSell', 'isAvailable', 'available', 'inStock'])
  const description = pick(item, ['productDescription', 'description'])
  return {
    taagerId: String(id).slice(0, 100),
    name: name.trim().slice(0, 120),
    costCents: Math.round(price * 100),
    available: available === undefined ? true : Boolean(available),
    imageUrl: image && /^https:\/\//i.test(image) ? image.slice(0, 1000) : null,
    description: typeof description === 'string' ? description.slice(0, 3000) : '',
  }
}

async function fetchAll(warnings: string[]): Promise<TaagerProduct[]> {
  const out = new Map<string, TaagerProduct>()
  for (let page = 1; page <= MAX_PAGES; page += 1) {
    const result = await taagerGet('/product/', { page: String(page), limit: String(PAGE_SIZE), taager_import: '1' })
    if (!result.ok) throw new Error(`Taager رد بحالة ${result.status}: ${result.snippet}`)
    const list = extractList(result.body)
    if (!list) throw new Error('شكل رد Taager مش متوقع (مفيش قايمة منتجات). مفيش حاجة اتغيرت.')
    if (list.length === 0) break
    const before = out.size
    for (const raw of list) {
      const product = normalizeProduct(raw)
      if (product) out.set(product.taagerId, product)
      else warnings.push('منتج بصيغة مش مفهومة اتخطى')
    }
    if (out.size === before) break // same page repeated: API ignores paging
    if (out.size >= MAX_PRODUCTS) { warnings.push(`وقفنا عند ${MAX_PRODUCTS} منتج`); break }
  }
  return [...out.values()]
}

export async function getTaagerStatus() {
  const db = await getDb()
  const rows = await db.all<{ key: string; value: string }>('SELECT key, value FROM meta WHERE key IN (?, ?)', [KEY_ENABLED, KEY_LAST])
  const by = new Map(rows.map((r) => [r.key, r.value]))
  let count: { n: number } | undefined
  let schemaReady = true
  try { count = await db.get<{ n: number }>(`SELECT COUNT(*) AS n FROM taager_links`) } catch (error) { if (!isMissingTaagerTable(error)) throw error; schemaReady = false }
  let last: SyncReport | null = null
  try { last = by.get(KEY_LAST) ? (JSON.parse(by.get(KEY_LAST) as string) as SyncReport) : null } catch { last = null }
  return {
    schemaReady,
    enabled: schemaReady && by.get(KEY_ENABLED) === '1',
    keyConfigured: taagerConfigured(),
    ordersEnabled: process.env.TAAGER_ORDERS_ENABLED === 'true',
    taagerProducts: Number(count?.n ?? 0),
    lastSync: last,
  }
}

export async function setTaagerEnabled(enabled: unknown) {
  const db = await getDb()
  if (typeof enabled !== 'boolean') throw new ApiError(400, 'القيمة مش صحيحة')
  if (enabled && !(await getTaagerStatus()).schemaReady) throw new ApiError(409, SCHEMA_MISSING)
  await db.run('INSERT INTO meta (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value', [KEY_ENABLED, enabled ? '1' : '0'])
  return getTaagerStatus()
}

async function saveReport(db: Db, report: SyncReport) {
  await db.run('INSERT INTO meta (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value', [KEY_LAST, JSON.stringify(report)])
  try {
    await db.run('INSERT INTO taager_sync_log (id, created_at, dry_run, ok, summary) VALUES (?, ?, ?, ?, ?)', [makeId(), report.at, report.dryRun ? 1 : 0, report.ok ? 1 : 0, JSON.stringify({ ...report, warnings: report.warnings.slice(0, 20) })])
  } catch (error) { if (!isMissingTaagerTable(error)) throw error }
}

/**
 * Sync Taager catalog into products. dryRun=true reads Taager and reports what WOULD change without writing products.
 * A real run needs the owner switch ON.
 */
export async function syncTaagerCatalog(options: { dryRun: boolean }): Promise<SyncReport> {
  const db = await getDb()
  const report: SyncReport = { ok: false, dryRun: options.dryRun, fetched: 0, created: 0, updated: 0, unchanged: 0, deactivated: 0, skipped: 0, warnings: [], at: nowIso() }
  const status = await getTaagerStatus()
  if (!status.schemaReady) throw new ApiError(409, SCHEMA_MISSING)
  if (!options.dryRun && !status.enabled) throw new ApiError(409, 'مزامنة تاجر مقفولة. شغّلها الأول من لوحة التحكم.')
  if (!status.keyConfigured) throw new ApiError(400, 'TAAGER_API_KEY مش متضبط في Vercel')
  try {
    const products = await fetchAll(report.warnings)
    report.fetched = products.length
    if (products.length === 0) throw new Error('Taager رجّع صفر منتجات. مفيش حاجة اتغيرت.')
    const owner = await db.get<{ id: string }>(`SELECT id FROM users WHERE role = 'owner' LIMIT 1`)
    if (!owner) throw new Error('مفيش حساب مالك')
    const existing = await db.all<{ id: string; taagerId: string; stock: number; priceCents: number; active: number; taagerCostCents: number | null; imageUrl: string | null; imageData: string | null; name: string }>(
      `SELECT p.id, l.taager_id, p.stock, p.price_cents, p.active, l.taager_cost_cents, p.image_url, p.image_data, p.name FROM taager_links l JOIN products p ON p.id = l.product_id`,
    )
    const byTaager = new Map(existing.map((row) => [row.taagerId, row]))
    const now = nowIso()
    const writes: Array<(db: Db) => Promise<void>> = []
    for (const item of products) {
      const row = byTaager.get(item.taagerId)
      if (!row) {
        report.created += 1
        const productId = makeId()
        writes.push(async (d) => {
          await d.run(
            `INSERT INTO products (id, vendor_id, category_id, name, description, price_cents, old_price_cents, stock, image_url, image_data, commission_percent, active, created_at, updated_at)
             VALUES (?, ?, NULL, ?, ?, ?, NULL, ?, ?, NULL, 0, 0, ?, ?)`,
            [productId, owner.id, item.name, item.description, item.costCents, item.available ? AVAILABLE_STOCK : 0, item.imageUrl, now, now],
          )
          await d.run('INSERT INTO taager_links (product_id, taager_id, taager_cost_cents, synced_at) VALUES (?, ?, ?, ?)', [productId, item.taagerId, item.costCents, now])
        })
        continue
      }
      const newStock = !item.available ? 0 : row.stock > 0 ? row.stock : AVAILABLE_STOCK
      const belowCost = Number(row.priceCents) < item.costCents
      const changed = newStock !== row.stock || item.costCents !== Number(row.taagerCostCents ?? -1) || (!row.imageData && item.imageUrl !== row.imageUrl && item.imageUrl !== null)
      if (belowCost && Number(row.active) === 1) report.deactivated += 1
      if (!changed && !(belowCost && Number(row.active) === 1)) { report.unchanged += 1; continue }
      report.updated += 1
      // The selling price is never changed by sync. If it fell below Taager's cost the product is hidden (Taager rejects orders priced below cost).
      writes.push(async (d) => {
        await d.run(
          `UPDATE products SET stock = ?, updated_at = ?,
             image_url = CASE WHEN image_data IS NULL AND CAST(? AS TEXT) IS NOT NULL THEN CAST(? AS TEXT) ELSE image_url END,
             active = CASE WHEN price_cents < CAST(? AS BIGINT) THEN 0 ELSE active END
           WHERE id = ? AND id IN (SELECT product_id FROM taager_links)`,
          [newStock, now, item.imageUrl, item.imageUrl, item.costCents, row.id],
        )
        await d.run('UPDATE taager_links SET taager_cost_cents = ?, synced_at = ? WHERE product_id = ?', [item.costCents, now, row.id])
      })
    }
    if (!options.dryRun && writes.length) await tx(async (d) => { for (const write of writes) await write(d) })
    report.ok = true
  } catch (error) {
    report.error = error instanceof Error ? error.message : 'خطأ غير معروف'
    console.error('[taager-sync]', report.error)
  }
  await saveReport(db, report)
  return report
}

/** Read-only check that the key works: one GET, no writes. */
export async function probeTaager() {
  const result = await taagerGet('/product/', { page: '1', limit: '1' })
  const list = extractList(result.body)
  return { httpStatus: result.status, ok: result.ok, looksLikeProducts: Boolean(list && list.length > 0), sampleFields: list && asRecord(list[0]) ? Object.keys(asRecord(list[0]) as object).slice(0, 25) : [], note: result.ok ? '' : result.snippet }
}
