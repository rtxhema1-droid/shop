import { createHash, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto'

export function hashPassword(password: string) {
  const salt = randomBytes(16)
  const derived = scryptSync(password, salt, 64)
  return `${salt.toString('hex')}:${derived.toString('hex')}`
}

export function verifyPassword(password: string, saved: string) {
  const [saltHex, hashHex] = saved.split(':')
  if (!saltHex || !hashHex) return false
  const expected = Buffer.from(hashHex, 'hex')
  const actual = scryptSync(password, Buffer.from(saltHex, 'hex'), expected.length)
  return expected.length === actual.length && timingSafeEqual(expected, actual)
}

export function newToken() {
  return randomBytes(32).toString('base64url')
}

export function hashToken(token: string) {
  return createHash('sha256').update(token).digest('hex')
}

// hash وهمي بنقارن عليه لما المستخدم مش موجود، عشان زمن الرد يبقى واحد وميتعرفش مين مسجل
const DUMMY_HASH = hashPassword(randomBytes(12).toString('hex'))
export function burnVerify(password: string) {
  verifyPassword(password, DUMMY_HASH)
}

/**
 * كلمات سر ضعيفة/قديمة عايزين ننبّه المالك لو حسابه لسه عليها (زي كلمة السر الافتراضية القديمة).
 * بتتحدد من متغيّر بيئة OWNER_WEAK_PASSWORDS مفصولة بفاصلة — ومش مكتوبة في الكود أبداً،
 * لأن الريبو عام وأي كلمة سر مكتوبة فيه بتبقى مرشّح جاهز لأي حد يقرا الكود.
 */
export function weakPasswordCandidates() {
  return (process.env.OWNER_WEAK_PASSWORDS || '')
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean)
}
