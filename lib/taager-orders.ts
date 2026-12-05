import { getDb, nowIso } from '@/lib/db'
import { ApiError } from '@/lib/errors'
import { isMissingTaagerTable, taagerConfigured, taagerHttpPostImpl } from '@/lib/taager'

/**
 * Taager order submission (Phase 2). OFF by default.
 *
 * - Gated by env TAAGER_ORDERS_ENABLED=true. Without it nothing is ever sent.
 * - NOT wired into checkout. The owner triggers it per order (POST /api/taager/orders/:id/submit) until the customer-data flow is approved.
 * - Only orders whose items are ALL Taager-sourced products can be submitted.
 * - Customer data sent to Taager: name, phone, address, governorate, note. Nothing else.
 * - Payload shape comes from Taager's official WooCommerce plugin. Undocumented: the exact auth and province naming are unconfirmed.
 */

export const taagerOrdersEnabled = () => process.env.TAAGER_ORDERS_ENABLED === 'true'

type OrderRow = { id: string; customerName: string; customerPhone: string; deliveryAddress: string; notes: string; zoneName: string; subtotalCents: number; shippingFeeCents: number; status: string }
type ItemRow = { productId: string; quantity: number; unitPriceCents: number; taagerId: string | null; source: string | null }

export async function buildTaagerOrderPayload(orderId: string) {
  const db = await getDb()
  const order = await db.get<OrderRow>('SELECT id, customer_name, customer_phone, delivery_address, notes, zone_name, subtotal_cents, shipping_fee_cents, status FROM orders WHERE id = ?', [orderId])
  if (!order) throw new ApiError(404, 'الطلب مش موجود')
  let items: ItemRow[]
  try { items = await db.all<ItemRow>(
    `SELECT oi.product_id, oi.quantity, oi.unit_price_cents, l.taager_id, CASE WHEN l.product_id IS NULL THEN NULL ELSE 'taager' END AS source FROM order_items oi LEFT JOIN taager_links l ON l.product_id = oi.product_id WHERE oi.order_id = ?`,
    [orderId],
  ) } catch (error) { if (isMissingTaagerTable(error)) throw new ApiError(409, 'جداول تاجر لسه ما اتجهزتش.'); throw error }
  if (items.length === 0) throw new ApiError(409, 'الطلب مفيهوش منتجات')
  if (items.some((item) => item.source !== 'taager' || !item.taagerId)) throw new ApiError(409, 'الطلب فيه منتجات مش من تاجر. مبيتبعتش لتاجر.')
  const egp = (cents: number) => Math.round(Number(cents) / 100)
  const payload = {
    isExternal: true,
    externalName: 'RTX SHOP',
    orderReceivedBy: 'RTX_SHOP_API',
    status: 'order_received',
    customerName: order.customerName,
    fullAddress: order.deliveryAddress,
    province: order.zoneName, // UNCONFIRMED: Taager may expect its own province name/code
    phoneNumber: order.customerPhone,
    phoneNumberAlt: '',
    message: order.notes || '',
    cashOnDelivery: egp(Number(order.subtotalCents) + Number(order.shippingFeeCents)),
    productIds: items.map((item) => item.taagerId as string),
    productPrices: items.map((item) => egp(Number(item.unitPriceCents) * Number(item.quantity))), // line totals, as the official plugin sends
    productQuantities: items.map((item) => Number(item.quantity)),
  }
  return payload
}

/** Submits one order. Returns without calling Taager unless the flag is on. */
export async function submitOrderToTaager(orderId: string, options: { dryRun?: boolean } = {}) {
  const payload = await buildTaagerOrderPayload(orderId)
  if (options.dryRun) return { sent: false, dryRun: true, payload }
  if (!taagerOrdersEnabled()) throw new ApiError(409, 'إرسال الطلبات لتاجر مقفول (TAAGER_ORDERS_ENABLED).')
  if (!taagerConfigured()) throw new ApiError(400, 'TAAGER_API_KEY مش متضبط')
  const db = await getDb()
  let prior: { taagerOrderId: string | null; status: string } | undefined
  try { prior = await db.get<{ taagerOrderId: string | null; status: string }>('SELECT taager_order_id, status FROM taager_orders WHERE order_id = ?', [orderId]) } catch (error) { if (isMissingTaagerTable(error)) throw new ApiError(409, 'جداول تاجر لسه ما اتجهزتش.'); throw error }
  if (prior?.taagerOrderId) throw new ApiError(409, 'الطلب ده اتبعت لتاجر قبل كده')
  // Reserve the row first so a double click cannot send twice.
  const reserved = await db.run(
    `INSERT INTO taager_orders (order_id, status, updated_at) VALUES (?, 'sending', ?) ON CONFLICT (order_id) DO UPDATE SET status = 'sending', updated_at = excluded.updated_at WHERE taager_orders.status <> 'sending' AND taager_orders.taager_order_id IS NULL`,
    [orderId, nowIso()],
  )
  if (!reserved.changes) throw new ApiError(409, 'الطلب ده بيتبعت دلوقتي')
  try {
    const result = await taagerHttpPostImpl('/orders', payload)
    const body = result.body as { data?: { orderID?: string }; orderID?: string } | null
    const taagerOrderId = body?.data?.orderID ?? body?.orderID ?? null
    if (!result.ok || !taagerOrderId) {
      const reason = `Taager رد بحالة ${result.status}: ${result.snippet}`
      await db.run(`UPDATE taager_orders SET status = 'failed', last_error = ?, updated_at = ? WHERE order_id = ?`, [reason, nowIso(), orderId])
      throw new ApiError(502, reason)
    }
    await db.run(`UPDATE taager_orders SET status = 'submitted', taager_order_id = ?, last_error = NULL, submitted_at = ?, updated_at = ? WHERE order_id = ?`, [String(taagerOrderId), nowIso(), nowIso(), orderId])
    return { sent: true, taagerOrderId: String(taagerOrderId) }
  } catch (error) {
    if (!(error instanceof ApiError)) {
      await db.run(`UPDATE taager_orders SET status = 'failed', last_error = ?, updated_at = ? WHERE order_id = ?`, ['network error', nowIso(), orderId])
      throw new ApiError(502, 'مقدرناش نوصل لتاجر. الطلب لسه ما اتبعتش.')
    }
    throw error
  }
}
