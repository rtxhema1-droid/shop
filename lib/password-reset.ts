import { randomInt } from 'node:crypto'
import { getDb, makeId, nowIso, tx, type Db } from '@/lib/db'
import { hashPassword, verifyPassword } from '@/lib/security'
import { parseEgyptianPhone } from '@/lib/phone'
import { ApiError } from '@/lib/errors'
import { requirePassword } from '@/lib/validate'
import { sendPasswordResetCode, whatsappApiEnabled } from '@/lib/whatsapp'

/**
 * استعادة كلمة السر بكود واتساب:
 *  1) العميل بيكتب رقمه → بنبعت كود 6 أرقام على واتساب (لو الرقم متسجل).
 *  2) بيكتب الكود + كلمة السر الجديدة → بنغيّر الهاش وبنلغي كل الجلسات القديمة.
 * الكود نفسه مايتخزنش أبداً — بنخزن hash بـ scrypt بس، وصلاحيته 10 دقايق، وبيتستخدم مرة واحدة.
 */

const CODE_TTL_MS = 10 * 60 * 1000
const MAX_ATTEMPTS = 5
const WINDOW_MS = 10 * 60 * 1000
const COOLDOWN_MS = 60 * 1000
const MAX_PER_PHONE = 3
const MAX_PER_IP = 12
const MAX_VERIFY_PER_IP = 30

/** نفس الرد في كل الحالات: موجود / مش موجود / اتبعت / مفيش واتساب متظبط */
export const RESET_REQUEST_MESSAGE = 'لو الرقم ده متسجل عندنا، هيوصلك كود على واتساب في خلال دقيقة.'
const BAD_CODE = 'الكود غلط أو انتهت مدته — اطلب كود جديد'

type Json = Record<string, unknown>

/** بيحسب المحاولات الأخيرة تحت مفتاح معين، ولو عدّت الحد بيرفض */
async function assertBelowLimit(db: Db, key: string, limit: number, message: string) {
  const since = new Date(Date.now() - WINDOW_MS).toISOString()
  const row = await db.get<{ total: number }>('SELECT COUNT(*) AS total FROM login_attempts WHERE identifier = ? AND created_at > ?', [key, since])
  if (Number(row?.total ?? 0) >= limit) throw new ApiError(429, message)
}

async function recordAttempt(db: Db, key: string) {
  await db.run('INSERT INTO login_attempts (id, identifier, created_at) VALUES (?, ?, ?)', [makeId(), key, nowIso()])
}

/** آخر مرة اتعمل فيها طلب كود للرقم ده (عشان الـ cooldown يبقى واحد للكل، متسجل أو لأ) */
async function lastRequestAt(db: Db, key: string) {
  const row = await db.get<{ createdAt: string }>('SELECT created_at FROM login_attempts WHERE identifier = ? ORDER BY created_at DESC LIMIT 1', [key])
  return row ? Date.parse(row.createdAt) : 0
}

export async function requestPasswordReset(input: Json, ip = 'unknown') {
  const phone = parseEgyptianPhone(input.phone)
  if (!phone) throw new ApiError(400, 'اكتب رقم موبايل مصري صحيح زي 01012345678')

  const db = await getDb()
  const phoneKey = `reset-phone:${phone}`
  const ipKey = `reset-ip:${ip}`
  const tooMany = 'طلبت كود كتير في وقت قصير — استنى شوية وجرب تاني'
  await assertBelowLimit(db, phoneKey, MAX_PER_PHONE, tooMany)
  await assertBelowLimit(db, ipKey, MAX_PER_IP, tooMany)
  if (Date.now() - (await lastRequestAt(db, phoneKey)) < COOLDOWN_MS) {
    throw new ApiError(429, 'استنى دقيقة قبل ما تطلب كود جديد')
  }
  await recordAttempt(db, phoneKey)
  await recordAttempt(db, ipKey)

  // مفيش واتساب متظبط في البيئة دي؟ بنقولها للعميل بصراحة بدل ما نوهمه إن فيه كود في السكة
  if (!whatsappApiEnabled()) return { ok: true, delivery: 'off' as const, message: RESET_REQUEST_MESSAGE }

  // الرد واحد للكل، فبنحسب الـ hash على طول عشان زمن الرد مايفرقش بين رقم متسجل ورقم لأ
  const code = String(randomInt(0, 1_000_000)).padStart(6, '0')
  const codeHash = hashPassword(code)
  const delivery = process.env.WHATSAPP_AUTH_TEMPLATE_NAME ? ('template' as const) : ('text' as const)

  const users = await db.all<{ id: string }>(
    'SELECT id FROM users WHERE phone = ? OR username = ? ORDER BY created_at ASC LIMIT 2',
    [phone, phone],
  )
  // أكتر من حساب على نفس الرقم؟ منعملش reset لحساب ممكن ميكونش بتاعه
  if (users.length === 1) {
    const userId = users[0].id
    const createdAt = nowIso()
    await db.run('UPDATE password_resets SET consumed = 1 WHERE user_id = ? AND consumed = 0', [userId])
    await db.run(
      'INSERT INTO password_resets (id, user_id, phone, code_hash, expires_at, attempts, consumed, created_at) VALUES (?, ?, ?, ?, ?, 0, 0, ?)',
      [makeId(), userId, phone, codeHash, new Date(Date.now() + CODE_TTL_MS).toISOString(), createdAt],
    )
    const sent = await sendPasswordResetCode(phone, code)
    if (!sent.delivered) console.warn('[rtx-shop-reset] code delivery failed', sent.channel)
    if (Math.random() < 0.1) {
      await db.run('DELETE FROM password_resets WHERE created_at < ?', [new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString()])
    }
  }
  return { ok: true, delivery, message: RESET_REQUEST_MESSAGE }
}

export async function verifyPasswordReset(input: Json, ip = 'unknown') {
  const phone = parseEgyptianPhone(input.phone)
  if (!phone) throw new ApiError(400, 'اكتب رقم موبايل مصري صحيح زي 01012345678')
  const code = typeof input.code === 'string' ? input.code.replace(/\D/g, '') : ''
  if (code.length !== 6) throw new ApiError(400, BAD_CODE)
  const password = requirePassword(input.newPassword)

  const db = await getDb()
  const ipKey = `reset-verify:${ip}`
  await assertBelowLimit(db, ipKey, MAX_VERIFY_PER_IP, 'حاولت كتير — استنى شوية وجرب تاني')
  await recordAttempt(db, ipKey)

  const row = await db.get<{ id: string; userId: string; codeHash: string; attempts: number }>(
    'SELECT id, user_id, code_hash, attempts FROM password_resets WHERE phone = ? AND consumed = 0 AND expires_at > ? ORDER BY created_at DESC LIMIT 1',
    [phone, nowIso()],
  )
  if (!row) throw new ApiError(400, BAD_CODE)

  const attempts = Number(row.attempts ?? 0)
  if (attempts >= MAX_ATTEMPTS) {
    await db.run('UPDATE password_resets SET consumed = 1 WHERE id = ?', [row.id])
    throw new ApiError(400, BAD_CODE)
  }
  let good = false
  try {
    good = verifyPassword(code, row.codeHash)
  } catch {
    good = false
  }
  if (!good) {
    const next = attempts + 1
    await db.run('UPDATE password_resets SET attempts = ?, consumed = ? WHERE id = ?', [next, next >= MAX_ATTEMPTS ? 1 : 0, row.id])
    throw new ApiError(400, BAD_CODE)
  }

  const passwordHash = hashPassword(password)
  await tx(async (inner) => {
    await inner.run('UPDATE users SET password_hash = ? WHERE id = ?', [passwordHash, row.userId])
    // كل الكوكيز القديمة بتبطل من أول لحظة
    await inner.run('DELETE FROM sessions WHERE user_id = ?', [row.userId])
    await inner.run('UPDATE password_resets SET consumed = 1 WHERE user_id = ?', [row.userId])
  })
  return { ok: true }
}
