'use client'

import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent, type PointerEvent as ReactPointerEvent } from 'react'
import { ArrowUpRight, Eye, EyeOff, LogIn, UserPlus } from 'lucide-react'
import { STORE_NAME, WHATSAPP_DISPLAY } from '@/lib/config'
import { Hue, LangSwitch, useLang } from './i18n'
import { Field, Modal, api, errorText, formValues } from './shared'

type Mode = 'in' | 'up'
/** حالة الروبوت: بيتفاعل مع اللي بيحصل في الفورم */
type Mood = 'idle' | 'watching' | 'hiding' | 'busy' | 'error'

// ───────────────────────── نسيت كلمة السر (كود إيميل) ─────────────────────────

const RESET_NOTICE = 'هيبعتلك كود ٦ أرقام على إيميلك. لو مش لاقيه، بص في السبام.'
const RESET_NOTICE_EN = 'A 6-digit code goes to your email. Can\'t find it? Check your spam folder.'
/** نفس مدة الانتظار المسموحة في السيرفر (COOLDOWN في lib/password-reset.ts) — أقل من كده السيرفر بيرفض */
const RESET_COOLDOWN = 60

/**
 * 6 خانات كود للعرض بس، والقيمة الحقيقية في input واحد مخفي فوقهم:
 * كيبورد الموبايل والـautofill بيشتغلوا مع الـinput المخفي، والخانات بتتحرك (الرقم بيلف ويكبر).
 */
function CodeBoxes({ value, onChange, disabled, shake }: { value: string; onChange: (next: string) => void; disabled?: boolean; shake?: boolean }) {
  const { tr } = useLang()
  const field = useRef<HTMLInputElement>(null)
  const digits = Array.from({ length: 6 }, (_, index) => value[index] ?? '')
  const active = Math.min(value.length, 5)

  useEffect(() => {
    if (!disabled) field.current?.focus()
  }, [disabled])

  return (
    <div className={`code-boxes ${shake ? 'shake' : ''}`} dir="ltr" onClick={() => field.current?.focus()}>
      <div className="code-box-row">
        {digits.map((digit, index) => (
          <span key={`${index}-${digit}`} className={`code-box ${digit ? 'filled' : ''} ${index === active && !disabled ? 'on' : ''}`} aria-hidden="true">
            {digit && <b>{digit}</b>}
          </span>
        ))}
      </div>
      <input
        ref={field}
        className="code-field"
        value={value}
        onChange={(event) => onChange(event.target.value.replace(/\D/g, '').slice(0, 6))}
        inputMode="numeric"
        autoComplete="one-time-code"
        pattern="[0-9]*"
        maxLength={6}
        disabled={disabled}
        aria-label={tr('الكود 6 أرقام', 'The 6-digit code')}
      />
    </div>
  )
}

/** خطوتين: الإيميل → كود 6 أرقام + كلمة سر جديدة. الرد في الخطوة الأولى واحد للكل. */
function PasswordReset({ onBack }: { onBack: () => void }) {
  const { tr } = useLang()
  const [step, setStep] = useState<'email' | 'code'>('email')
  const [email, setEmail] = useState('')
  const [code, setCode] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [offline, setOffline] = useState(false)
  const [done, setDone] = useState(false)
  const [show, setShow] = useState(false)
  const [verified, setVerified] = useState(false)
  const [shake, setShake] = useState(false)
  const [cooldown, setCooldown] = useState(0)

  useEffect(() => {
    if (cooldown <= 0) return
    const timer = window.setTimeout(() => setCooldown((value) => value - 1), 1000)
    return () => window.clearTimeout(timer)
  }, [cooldown])

  function wobble() {
    setShake(true)
    window.setTimeout(() => setShake(false), 480)
  }

  async function askCode(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    setBusy(true)
    setError('')
    const values = formValues(event)
    try {
      const data = await api<{ delivery: string; message?: string }>('password-reset/request', 'POST', { email: values.email })
      if (data.delivery === 'off') {
        setOffline(true)
        return
      }
      setEmail(values.email)
      setCode('')
      setCooldown(RESET_COOLDOWN)
      setStep('code')
    } catch (reason) {
      setError(errorText(reason, tr('مش قادر أبعت الكود دلوقتي — جرب تاني', 'Could not send the code. Try again.')))
    } finally {
      setBusy(false)
    }
  }

  async function saveNew(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    if (code.length !== 6) {
      setError(tr('اكتب الـ٦ أرقام كلها.', 'Enter all 6 digits.'))
      wobble()
      return
    }
    setBusy(true)
    setError('')
    const values = formValues(event)
    try {
      await api('password-reset/verify', 'POST', { email, code, newPassword: values.newPassword })
      setVerified(true)
      window.setTimeout(() => setDone(true), 1100)
    } catch (reason) {
      setError(errorText(reason, tr('الكود غلط أو انتهت مدته — اطلب كود جديد', 'That code is wrong or expired. Ask for a new one.')))
      setCode('')
      wobble()
    } finally {
      setBusy(false)
    }
  }

  async function resend() {
    if (busy || cooldown > 0) return
    setBusy(true)
    setError('')
    try {
      const data = await api<{ delivery: string; message?: string }>('password-reset/request', 'POST', { email })
      if (data.delivery === 'off') {
        setOffline(true)
        return
      }
      setCode('')
      setCooldown(RESET_COOLDOWN)
    } catch (reason) {
      setError(errorText(reason, tr('مش قادر أبعت تاني دلوقتي — استنى شوية وجرب.', 'Could not resend right now. Wait a moment and try again.')))
    } finally {
      setBusy(false)
    }
  }

  if (verified && !done) {
    return (
      <div className="stack auth-form code-ok">
        <span className="code-check" aria-hidden="true">
          <svg viewBox="0 0 24 24"><path d="M5 13l4 4L19 7" strokeLinecap="round" strokeLinejoin="round" /></svg>
        </span>
        <p className="code-ok-text">{tr('تم التحقق', 'Verified')}</p>
      </div>
    )
  }

  if (done) {
    return (
      <div className="stack auth-form">
        <p className="auth-swap">{tr('تمام — كلمة السر اتغيرت، وأي جهاز تاني كان داخل خرج.', 'Done. Your password changed, and any other signed-in device was signed out.')}</p>
        <button className="btn btn-primary btn-lg full-w auth-go" type="button" onClick={onBack}>{tr('ادخل بكلمة السر الجديدة', 'Sign in with the new password')}</button>
      </div>
    )
  }

  if (offline) {
    return (
      <div className="stack auth-form">
        <p className="auth-swap">{tr(`استعادة كلمة السر بالإيميل مش متاحة دلوقتي. كلم المتجر على ${WHATSAPP_DISPLAY} ونغيّرها لك.`, `Email reset isn't available right now. Message the shop on ${WHATSAPP_DISPLAY} and we'll change it for you.`)}</p>
        <button className="btn btn-lg full-w" type="button" onClick={onBack}>{tr('رجوع', 'Back')}</button>
      </div>
    )
  }

  if (step === 'email') {
    return (
      <form className="stack auth-form" onSubmit={askCode}>
        <p className="notice">{tr(RESET_NOTICE, RESET_NOTICE_EN)}</p>
        <Field label={tr('الإيميل المسجل', 'Registered email')} hint={tr('هيوصلك عليه كود ٦ أرقام', 'A 6-digit code goes there')}>
          <input name="email" type="email" required maxLength={254} autoComplete="email" placeholder="name@example.com" dir="ltr" inputMode="email" />
        </Field>
        {error && <p className="form-error" role="alert">{error}</p>}
        <button className="btn btn-primary btn-lg full-w auth-go" type="submit" disabled={busy}>
          {busy ? tr('بيبعت…', 'Sending…') : tr('ابعتلي كود على الإيميل', 'Email me a code')}
        </button>
        <button type="button" className="auth-swap" onClick={onBack}>
          {tr('فاكرها؟', 'Remembered it?')} <b>{tr('ادخل', 'Sign in')}</b>
        </button>
      </form>
    )
  }

  return (
    <form className="stack auth-form" onSubmit={saveNew}>
      <p className="notice">{tr(RESET_NOTICE, RESET_NOTICE_EN)}</p>
      <Field label={tr('الكود (٦ أرقام)', 'Code (6 digits)')} hint={email} className="code-field-wrap">
        <CodeBoxes value={code} onChange={setCode} disabled={busy} shake={shake} />
      </Field>
      <button type="button" className="auth-resend" onClick={resend} disabled={busy || cooldown > 0}>
        {cooldown > 0
          ? tr(`مبعتلكش كود؟ استنى ${cooldown} ثانية`, `No code yet? Retry in ${cooldown}s`)
          : tr('مبعتلكش كود؟ ابعت تاني', "Didn't get a code? Send again")}
      </button>
      <input type="hidden" name="code" value={code} readOnly />
      <Field label={tr('كلمة السر الجديدة', 'New password')} hint={tr('8 على الأقل', '8+ characters')}>
        <div className="pw">
          <input name="newPassword" type={show ? 'text' : 'password'} required minLength={8} maxLength={200} autoComplete="new-password" dir="ltr" />
          <button
            type="button"
            className="icon-btn"
            onClick={() => setShow(!show)}
            aria-label={show ? tr('إخفاء كلمة السر', 'Hide password') : tr('إظهار كلمة السر', 'Show password')}
          >
            {show ? <EyeOff /> : <Eye />}
          </button>
        </div>
      </Field>
      {error && <p className="form-error" role="alert">{error}</p>}
      <button className="btn btn-primary btn-lg full-w auth-go" type="submit" disabled={busy}>
        {busy ? tr('بيتأكد…', 'Checking…') : tr('غيّر كلمة السر', 'Set the new password')}
      </button>
      <button type="button" className="auth-swap" onClick={() => { setStep('email'); setError(''); setCode('') }}>
        {tr('الإيميل غلط؟', 'Wrong email?')} <b>{tr('غيّره', 'Change it')}</b>
      </button>
    </form>
  )
}

// ───────────────────────── نموذج الدخول/التسجيل (مشترك بين البوابة والمودال) ─────────────────────────

function AuthForm({ mode, onMode, compact, onMood }: { mode: Mode; onMode: (mode: Mode) => void; compact?: boolean; onMood?: (mood: Mood) => void }) {
  const { tr } = useLang()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [show, setShow] = useState(false)
  const [reset, setReset] = useState(false)

  if (reset) return <PasswordReset onBack={() => { setReset(false); setError('') }} />

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    setBusy(true)
    setError('')
    onMood?.('busy')
    const values = formValues(event)
    try {
      await api(mode === 'in' ? 'sign-in' : 'sign-up', 'POST', values)
      try { window.sessionStorage.setItem('rtx-welcome', mode) } catch {}
      window.location.reload()
    } catch (reason) {
      setError(errorText(reason, tr('حصلت مشكلة — جرب تاني', 'Something went wrong. Try again.')))
      setBusy(false)
      onMood?.('error')
    }
  }

  return (
    <form
      className="stack auth-form"
      onSubmit={submit}
      key={mode}
      onFocus={(event) => onMood?.((event.target as unknown as HTMLInputElement).name === 'password' && !show ? 'hiding' : 'watching')}
      onBlur={() => onMood?.('idle')}
    >
      {mode === 'up' && (
        <Field label={tr('الاسم', 'Name')}>
          <input name="name" required maxLength={100} autoComplete="name" placeholder={tr('الاسم بالكامل', 'Full name')} />
        </Field>
      )}
      {mode === 'in' ? (
        <Field label={tr('الموبايل أو اسم المستخدم', 'Phone or username')}>
          <input name="identifier" required maxLength={254} autoComplete="username" placeholder="01012345678" dir="ltr" inputMode="text" />
        </Field>
      ) : (
        <>
          <Field label={tr('الموبايل', 'Phone')}>
            <input name="phone" required autoComplete="tel" placeholder="01012345678" dir="ltr" inputMode="tel" />
          </Field>
          <Field label={tr('الإيميل', 'Email')} hint={tr('عليه كود استعادة كلمة السر', 'Used for password recovery')}>
            <input name="email" type="email" required maxLength={254} autoComplete="email" placeholder="name@example.com" dir="ltr" inputMode="email" />
          </Field>
        </>
      )}
      <Field label={tr('كلمة السر', 'Password')} hint={mode === 'up' ? tr('8 على الأقل', '8+ characters') : undefined}>
        <div className="pw">
          <input name="password" type={show ? 'text' : 'password'} required minLength={mode === 'up' ? 8 : 1} maxLength={200} autoComplete={mode === 'in' ? 'current-password' : 'new-password'} dir="ltr" />
          <button
            type="button"
            className="icon-btn"
            onClick={() => { const next = !show; setShow(next); onMood?.(next ? 'watching' : 'hiding') }}
            aria-label={show ? tr('إخفاء كلمة السر', 'Hide password') : tr('إظهار كلمة السر', 'Show password')}
          >
            {show ? <EyeOff /> : <Eye />}
          </button>
        </div>
      </Field>
      {mode === 'in' && (
        <button type="button" className="auth-forgot" onClick={() => { setReset(true); setError('') }}>
          {tr('نسيت كلمة السر؟', 'Forgot your password?')}
        </button>
      )}
      {error && <p className="form-error" role="alert">{error}</p>}
      <button className="btn btn-primary btn-lg full-w auth-go" type="submit" disabled={busy}>
        {busy ? tr('بيترفع…', 'Lifting…') : mode === 'in' ? <>{tr('افتح الشتر', 'Open the shutter')} <ArrowUpRight /></> : tr('سجّلني', 'Sign me up')}
      </button>
      <button type="button" className="auth-swap" onClick={() => { onMode(mode === 'in' ? 'up' : 'in'); setError('') }}>
        {mode === 'in'
          ? <>{compact ? tr('عميل جديد؟', 'New here?') : tr('أول مرة هنا؟', 'First time here?')} <b>{tr('اكتب اسمك', 'Sign up')}</b></>
          : <>{tr('عندك حساب؟', 'Have an account?')} <b>{tr('ادخل', 'Sign in')}</b></>}
      </button>
    </form>
  )
}

// ───────────────────────── الروبوت (بيتابع المؤشر بعينه) ─────────────────────────

function Robot({ lit, mood, up }: { lit: boolean; mood: Mood; up: boolean }) {
  const ref = useRef<SVGGElement>(null)
  useEffect(() => {
    if (!lit || mood === 'hiding') return
    const node = ref.current
    if (!node) return
    if (mood === 'watching') {
      node.style.setProperty('--px', '0px')
      node.style.setProperty('--py', '3.4px')
      return
    }
    const onMove = (event: PointerEvent) => {
      const box = node.getBoundingClientRect()
      const dx = event.clientX - (box.left + box.width / 2)
      const dy = event.clientY - (box.top + box.height / 2)
      const len = Math.hypot(dx, dy) || 1
      const reach = Math.min(1, len / 240)
      node.style.setProperty('--px', `${((dx / len) * 3.6 * reach).toFixed(2)}px`)
      node.style.setProperty('--py', `${((dy / len) * 3.6 * reach).toFixed(2)}px`)
    }
    window.addEventListener('pointermove', onMove, { passive: true })
    return () => window.removeEventListener('pointermove', onMove)
  }, [lit, mood])

  const mouth = !lit ? 'M52 82h16' : mood === 'error' ? 'M50 84q10-8 20 0' : mood === 'busy' ? 'M56 82h8' : 'M48 79q12 10 24 0'
  return (
    <g ref={ref} className={`bot ${lit ? 'awake' : 'asleep'} mood-${mood}`}>
      <g className="bot-float">
      <ellipse cx="60" cy="120" rx="38" ry="9" className="bot-shadow" fill="url(#shadow-soft)" />
      <g className="bot-tilt">
      <line x1="60" y1="21" x2="60" y2="7" className="bot-line" />
      <circle cx="60" cy="5.5" r="4.6" className="bot-tip" />
      <rect x="2" y="56" width="13" height="26" rx="6.5" className="bot-ear" />
      <rect x="105" y="56" width="13" height="26" rx="6.5" className="bot-ear" />
      <g className="bot-arm bot-arm-l">
        <line x1="18" y1="98" x2="10" y2="110" className="bot-limb" />
        <g transform="translate(10 110)">
          <path d="M0 0l-4 6" /><path d="M0 0l0 7" /><path d="M0 0l4 6" />
        </g>
      </g>
      <g className="bot-arm bot-arm-r">
        <line x1="102" y1="98" x2="110" y2="110" className="bot-limb" />
        <g transform="translate(110 110)">
          <path d="M0 0l-4 6" /><path d="M0 0l0 7" /><path d="M0 0l4 6" />
        </g>
      </g>
      <circle cx="60" cy="67" r="45" className="bot-ball" />
      <ellipse cx="41" cy="37" rx="19" ry="12" className="bot-spec" transform="rotate(-26 41 37)" />
      <ellipse cx="36" cy="31" rx="7" ry="4.4" className="bot-spec-core" transform="rotate(-26 36 31)" />
      <circle cx="60" cy="67" r="45" className="bot-ring" />
      <circle cx="60" cy="67" r="37" className="bot-face" />
      <circle cx="60" cy="67" r="37" className="bot-inset" />
      <path d="M27 50a37 37 0 0 1 66 0" className="bot-face-gloss" />
      {lit ? (
        <g className="bot-eyes">
          {[45, 75].map((x) => (
            <g key={x} transform={`translate(${x} 62)`}>
              <ellipse cy="8" rx="8" ry="2.6" className="bot-eye-shade" />
              <circle r="10" className="bot-eye" />
              <circle cx="-3.2" cy="-3.6" r="2.7" className="bot-eye-glint" />
              <circle r="4.6" className="bot-pupil" />
            </g>
          ))}
        </g>
      ) : (
        <g className="bot-closed">
          <path d="M35 63q10 7 20 0M65 63q10 7 20 0" />
        </g>
      )}
      <path d={mouth} className="bot-mouth" />
      {!lit && <text x="96" y="30" className="bot-z">z<tspan dx="3" dy="-7">Z</tspan></text>}
      <clipPath id="bot-clip"><circle cx="60" cy="67" r="37" /></clipPath>
      <g clipPath="url(#bot-clip)">
        <g className={`bot-hands ${mood === 'hiding' && lit ? 'up' : ''}`}>
          <rect x="31" y="52" width="26" height="26" rx="13" />
          <rect x="63" y="52" width="26" height="26" rx="13" />
        </g>
      </g>
      {up && lit && <circle cx="104" cy="30" r="3.4" className="bot-spark" />}
      </g>
      </g>
    </g>
  )
}

// ───────────────────────── المصباح والخيط ─────────────────────────

function Lamp({ lit, onToggle }: { lit: boolean; onToggle: () => void }) {
  const { tr } = useLang()
  const [pull, setPull] = useState(0)
  const [dragging, setDragging] = useState(false)
  const start = useRef<{ y: number; moved: boolean } | null>(null)

  const down = (event: ReactPointerEvent<SVGGElement>) => {
    event.currentTarget.setPointerCapture(event.pointerId)
    start.current = { y: event.clientY, moved: false }
    setDragging(true)
  }
  const move = (event: ReactPointerEvent<SVGGElement>) => {
    if (!start.current) return
    const dy = Math.max(0, Math.min(44, event.clientY - start.current.y))
    if (dy > 4) start.current.moved = true
    setPull(dy)
  }
  const release = () => {
    if (!start.current) return
    const { moved } = start.current
    const long = pull > 16
    start.current = null
    setDragging(false)
    setPull(0)
    if (long || !moved) onToggle()
  }
  const key = (event: KeyboardEvent<SVGGElement>) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault()
      onToggle()
    }
  }

  const end = 150 + pull
  return (
    <>
      <defs>
        <linearGradient id="lamp-beam" gradientUnits="userSpaceOnUse" x1="0" y1="108" x2="0" y2="356">
          <stop offset="0" stopColor="#FFB35C" stopOpacity="0.55" />
          <stop offset="1" stopColor="#FFB35C" stopOpacity="0" />
        </linearGradient>
        <linearGradient id="lamp-shade" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#0A141B" />
          <stop offset="0.14" stopColor="#33454F" />
          <stop offset="0.38" stopColor="#7C909C" />
          <stop offset="0.56" stopColor="#4C616D" />
          <stop offset="0.82" stopColor="#1E2E38" />
          <stop offset="1" stopColor="#080F15" />
        </linearGradient>
        <radialGradient id="bot-ball" cx="0.36" cy="0.24" r="0.92">
          <stop offset="0" stopColor="#41596A" />
          <stop offset="0.42" stopColor="#22343F" />
          <stop offset="1" stopColor="#0A1319" />
        </radialGradient>
        <linearGradient id="bot-face" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#04090D" />
          <stop offset="0.55" stopColor="#0C181F" />
          <stop offset="1" stopColor="#1E3039" />
        </linearGradient>
        <radialGradient id="bot-eye" cx="0.34" cy="0.28" r="0.85">
          <stop offset="0" stopColor="#FFFFFF" />
          <stop offset="0.58" stopColor="#E6EFF1" />
          <stop offset="1" stopColor="#9FB3BA" />
        </radialGradient>
        <linearGradient id="bot-ear" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#3C5160" />
          <stop offset="1" stopColor="#0D181F" />
        </linearGradient>
        <radialGradient id="shadow-soft" cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" stopColor="#000000" stopOpacity="0.62" />
          <stop offset="0.6" stopColor="#000000" stopOpacity="0.28" />
          <stop offset="1" stopColor="#000000" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="floor-pool" cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" stopColor="#FFB35C" stopOpacity="0.3" />
          <stop offset="1" stopColor="#FFB35C" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="lamp-bulb" cx="0.5" cy="0.4" r="0.7">
          <stop offset="0" stopColor="#FFFFFF" />
          <stop offset="0.45" stopColor="#FFE3BF" />
          <stop offset="1" stopColor="#FF8A3D" />
        </radialGradient>
      </defs>
      <polygon points="116,110 144,110 236,356 24,356" className={`lamp-beam ${lit ? 'on' : ''}`} fill="url(#lamp-beam)" />
      <ellipse cx="130" cy="352" rx="126" ry="20" className={`lamp-pool ${lit ? 'on' : ''}`} fill="url(#floor-pool)" />
      <g className={`lamp ${lit ? 'on' : ''}`}>
        <line x1="130" y1="0" x2="130" y2="58" className="lamp-wire" />
        <ellipse cx="130" cy="110" rx="52" ry="9" fill="url(#shadow-soft)" opacity="0.75" />
        <path d="M112 58H148L180 104H80Z" fill="url(#lamp-shade)" className="lamp-shade" />
        <path d="M84 103q46-11 92 0" fill="none" stroke="#A9BFC9" strokeOpacity="0.45" strokeWidth="1.4" strokeLinecap="round" />
        <ellipse cx="130" cy="104" rx="50" ry="5" className="lamp-rim" />
        <ellipse cx="130" cy="110" rx="14" ry="8.5" className={`lamp-bulb ${lit ? 'on' : ''}`} fill={lit ? 'url(#lamp-bulb)' : '#2B3B47'} />
        <g
          className={`lamp-cord ${dragging ? 'drag' : ''}`}
          role="button"
          tabIndex={0}
          aria-pressed={lit}
          aria-label={lit ? tr('اشدّ الخيط تاني لو عايز تطفّي', 'Pull the cord again to switch off') : tr('اشدّ الخيط عشان تنوّر', 'Pull the cord to switch on')}
          onPointerDown={down}
          onPointerMove={move}
          onPointerUp={release}
          onPointerCancel={release}
          onKeyDown={key}
        >
          <rect x="158" y="96" width="30" height="96" fill="transparent" />
          <line x1="173" y1="98" x2={173} y2={end} className="cord-line" />
          <circle cx="173" cy={end + 5} r="6" className="cord-bead" />
          <path d={`M168 ${end + 15}h10l-5 7z`} className="cord-hint" />
        </g>
      </g>
    </>
  )
}

// ───────────────────────── رسايل الروبوت (مش المعتاد) ─────────────────────────

function BotLine({ lit, mood, mode }: { lit: boolean; mood: Mood; mode: Mode }) {
  const { tr } = useLang()
  if (!lit) return <>{tr('…zZz… الأنوار مطفية. شدّ الخيط وصحّيني.', '…zZz… lights are off. Pull the cord, wake me.')}</>
  if (mood === 'hiding') return <>{tr('قفلت عيني. ', 'Eyes shut. ')}<Hue c="amber">{tr('وعد.', 'Promise.')}</Hue></>
  if (mood === 'watching') return <>{tr('تمام، ', 'Got it, ')}<Hue c="sky">{tr('شايفك', 'I see you')}</Hue>{tr('… كمّل.', '… go on.')}</>
  if (mood === 'busy') return <>{tr('ثواني… ', 'Hold on… ')}<Hue c="teal">{tr('بشدّ الشتر.', 'lifting the shutter.')}</Hue></>
  if (mood === 'error') return <>{tr('لأ… ', 'Nope… ')}<Hue c="coral">{tr('مش دي.', 'not that one.')}</Hue>{tr(' جرّب تاني.', ' Try again.')}</>
  return mode === 'in'
    ? <>{tr('نوّرنا… ', 'Lights are on… ')}<Hue c="teal">{tr('مين الزبون؟', 'who’s the customer?')}</Hue></>
    : <>{tr('زبون جديد؟ ', 'A new customer? ')}<Hue c="lilac">{tr('الدفتر فاضي', 'the ledger’s empty')}</Hue>{tr(' ومستنيك.', ' and waiting.')}</>
}

// قطرات المية على الخلفية (ثابتة عشان مفيش اختلاف بين السيرفر والمتصفح)
const DROPS = (() => {
  let seed = 7
  const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
  return Array.from({ length: 34 }, () => ({ x: rand() * 100, y: rand() * 100, s: 6 + rand() ** 2 * 44, o: 0.35 + rand() * 0.65 }))
})()

/** أول شاشة بيشوفها الزائر — المحل «مقفول» لحد ما يشدّ الخيط ويدخل */
export function WelcomeAuthScreen() {
  const { tr } = useLang()
  const [mode, setMode] = useState<Mode>('in')
  const [lit, setLit] = useState(false)
  const [ready, setReady] = useState(false)
  const [mood, setMood] = useState<Mood>('idle')
  const [swinging, setSwinging] = useState(true)

  // الرابط /shop#signup (من صفحة العرض) بيفتح شاشة إنشاء الحساب
  useEffect(() => {
    if (window.location.hash === '#signup') setMode('up')
  }, [])

  // الترتيب زي الفيديو: المصباح يتمرجح → ينوّر → الروبوت يصحى → الفورم يدخل من اليمين.
  // بنستنى مقدمة اللوجو تخلص (html[data-intro]) عشان الترتيب يتشاف مش يعدي ورا المقدمة.
  useEffect(() => {
    const timers: number[] = []
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const start = () => {
      timers.push(window.setTimeout(() => setSwinging(false), 950))
      if (calm) {
        setLit(true)
        setReady(true)
        return
      }
      timers.push(window.setTimeout(() => setLit(true), 520))
      timers.push(window.setTimeout(() => setReady(true), 1180))
    }
    if (!document.documentElement.dataset.intro) {
      start()
      return () => timers.forEach((timer) => window.clearTimeout(timer))
    }
    const observer = new MutationObserver(() => {
      if (document.documentElement.dataset.intro) return
      observer.disconnect()
      start()
    })
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-intro'] })
    return () => {
      observer.disconnect()
      timers.forEach((timer) => window.clearTimeout(timer))
    }
  }, [])

  const toggle = () => {
    setLit((value) => !value)
    setSwinging(true)
    window.setTimeout(() => setSwinging(false), 900)
  }

  return (
    <main className={`gate ${lit ? 'is-lit' : ''} ${ready ? 'is-ready' : ''}`}>
      <div className="gate-drops" aria-hidden="true">
        {DROPS.map((drop, index) => (
          <i key={index} style={{ left: `${drop.x}%`, top: `${drop.y}%`, width: drop.s, height: drop.s, opacity: drop.o }} />
        ))}
      </div>
      <div className="gate-top"><LangSwitch /></div>
      <section className="lamp-card">
        <div className="lamp-stage">
          <svg viewBox="0 0 260 360" className={`lamp-svg ${swinging ? 'swing' : ''}`} role="group" aria-label={tr('مصباح', 'Lamp')}>
            <Lamp lit={lit} onToggle={toggle} />
            <g transform="translate(70 226)" aria-hidden="true"><Robot lit={lit} mood={mood} up={mode === 'up'} /></g>
          </svg>
          <p className="bot-say" key={`${lit}-${mood}-${mode}`} aria-live="polite"><BotLine lit={lit} mood={mood} mode={mode} /></p>
        </div>
        <div className="lamp-panel" onFocusCapture={() => !lit && setLit(true)} onPointerDown={() => !lit && setLit(true)}>
          <header className="lamp-head">
            <div className="wordmark" aria-label="RTX SHOP"><span>RTX</span><i /><em>SHOP</em></div>
            <h1>
              {!lit
                ? <>{tr('المحل ', 'We’re ')}<Hue c="amber">{tr('مقفول.', 'closed.')}</Hue></>
                : mode === 'in'
                  ? <>{tr('النور ', 'Lights ')}<Hue c="teal">{tr('ولّع.', 'on.')}</Hue> {tr('إنت ', '')}<Hue c="lilac">{tr('مين؟', 'Who’s there?')}</Hue></>
                  : <>{tr('اكتب اسمك في ', 'Sign the ')}<Hue c="sky">{tr('الدفتر.', 'ledger.')}</Hue></>}
            </h1>
            <p>{lit ? (mode === 'in' ? tr('ادخل بالموبايل وكلمة السر.', 'Phone and password. That’s it.') : tr('ثواني وتبقى منّا.', 'Takes a minute.')) : tr('اشدّ الخيط، أو اضغط على أي حقل.', 'Pull the cord, or tap any field.')}</p>
          </header>
          <AuthForm mode={mode} onMode={setMode} onMood={setMood} />
        </div>
      </section>
    </main>
  )
}

export function AuthModal({ mode, onMode, onClose }: { mode: Mode | null; onMode: (mode: Mode) => void; onClose: () => void }) {
  const { tr } = useLang()
  return (
    <Modal open={mode !== null} onClose={onClose} size="sm">
      <div className="auth-head">
        <span className="auth-icon">{mode === 'up' ? <UserPlus /> : <LogIn />}</span>
        <h2>{mode === 'up' ? tr(`حسابك في ${STORE_NAME}`, `Your ${STORE_NAME} account`) : tr('أهلاً بعودتك', 'Welcome back')}</h2>
        <p>{mode === 'up' ? tr('بالموبايل. ثواني وتخلص.', 'Just your phone. Takes a minute.') : tr('سجّل دخولك وكمّل طلبك.', 'Sign in to finish your order.')}</p>
      </div>
      {mode && <AuthForm mode={mode} onMode={onMode} compact />}
    </Modal>
  )
}
