/**
 * إرسال إيميل كود استعادة كلمة السر عن طريق SendGrid API — اختياري.
 * بيشتغل بس لو SENDGRID_API_KEY متظبط. المرسل من MAIL_FROM (الافتراضي rtxhema1@gmail.com).
 * من غير SDK: fetch مباشر على https://api.sendgrid.com/v3/mail/send.
 * الكود عمره ما بيتطبع في اللوج ولا بيترجع في أي response.
 */
export const mailEnabled = () => Boolean((process.env.SENDGRID_API_KEY || '').trim())

/**
 * اسم المتجر اللي بيظهر في الإيميل. مقصود إنه مستقل عن STORE_NAME في lib/config.ts:
 * ده حالياً «RTX HEMA» ومستخدم في 29 مكان في الواجهة، فتغييره من هنا كان هيغيّر اسم الموقع كله.
 * لو الاسم اتغيّر في الواجهة، غيّره هنا كمان (أو اضبط MAIL_BRAND).
 */
export const MAIL_BRAND = (process.env.MAIL_BRAND || 'RTX SHOP').trim()

const mailFrom = () => (process.env.MAIL_FROM || 'rtxhema1@gmail.com').trim()

export const RESET_CODE_MINUTES = 10

function textBody(code: string) {
  return [
    `${MAIL_BRAND} — كود استعادة كلمة السر`,
    '',
    code,
    '',
    `الكود صالح ${RESET_CODE_MINUTES} دقايق، وبيتستخدم مرة واحدة بس.`,
    'لو مش إنت اللي طلبته، تجاهل الإيميل ده — ومتقولش الكود لأي حد.',
  ].join('\n')
}

function htmlBody(code: string) {
  return `<!doctype html>
<html lang="ar" dir="rtl">
  <body style="margin:0;padding:24px;background:#f4f5f7;font-family:'Segoe UI',Tahoma,Arial,sans-serif;color:#1b1d22">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:480px;margin:0 auto;background:#ffffff;border-radius:16px;padding:28px">
      <tr><td style="font-size:18px;font-weight:700;padding-bottom:8px">${MAIL_BRAND}</td></tr>
      <tr><td style="font-size:15px;padding-bottom:20px">استعادة كلمة السر</td></tr>
      <tr><td align="center" style="padding:18px 0;border:1px dashed #d6d9e0;border-radius:12px;font-size:34px;letter-spacing:10px;font-weight:700;direction:ltr">${code}</td></tr>
      <tr><td style="font-size:14px;padding-top:20px;line-height:1.7">
        الكود صالح ${RESET_CODE_MINUTES} دقايق، وبيتستخدم مرة واحدة بس.<br>
        لو مش إنت اللي طلبته، تجاهل الإيميل ده — ومتقولش الكود لأي حد.
      </td></tr>
      <tr><td style="font-size:12px;color:#7a7f8a;padding-top:24px">ده إيميل تلقائي من ${MAIL_BRAND}، مش محتاج ترد عليه.</td></tr>
    </table>
  </body>
</html>`
}

export async function sendPasswordResetEmail(to: string, code: string): Promise<boolean> {
  if (!mailEnabled()) return false
  const base = (process.env.SENDGRID_API_BASE || 'https://api.sendgrid.com').replace(/\/+$/, '')
  try {
    const response = await fetch(`${base}/v3/mail/send`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${(process.env.SENDGRID_API_KEY || '').trim()}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        personalizations: [{ to: [{ email: to }] }],
        from: { email: mailFrom(), name: MAIL_BRAND },
        subject: `كود استعادة كلمة السر — ${MAIL_BRAND}`,
        content: [
          { type: 'text/plain', value: textBody(code) },
          { type: 'text/html', value: htmlBody(code) },
        ],
      }),
      signal: AbortSignal.timeout(8000),
    })
    if (!response.ok) {
      console.error('[rtx-shop-mail] reset code send failed', response.status, (await response.text().catch(() => '')).slice(0, 300))
      return false
    }
    return true
  } catch (error) {
    console.error('[rtx-shop-mail] reset code send failed', error instanceof Error ? error.message : error)
    return false
  }
}
