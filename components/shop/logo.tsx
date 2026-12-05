import { useId } from 'react'

/** لوجو RTX SHOP: علامة (جناحين) + الاسم. نفس الشكل في المقدمة والهيدر والفوتر. */
export function LogoMark() {
  const id = `zg${useId().replace(/[^a-zA-Z0-9]/g, '')}`
  return (
    <svg className="zmark" viewBox="0 0 64 64" aria-hidden="true">
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#8B93FF" />
          <stop offset="1" stopColor="#3B4BF5" />
        </linearGradient>
      </defs>
      <g fill="none" stroke={`url(#${id})`} strokeWidth="3.2" strokeLinejoin="round" strokeLinecap="round">
        <path d="M20.5 27.5h23a2.2 2.2 0 0 1 2.2 1.9l1.9 16.4a2.6 2.6 0 0 1-2.6 2.9H18.9a2.6 2.6 0 0 1-2.6-2.9l1.9-16.4a2.2 2.2 0 0 1 2.3-1.9Z" />
        <path d="M25 28v-4.2a7 7 0 0 1 14 0V28" />
        <path d="M34.2 33.4l-4.6 6.6h4.2l-1.4 5.6 5.6-7.4h-4.2l1.4-4.8Z" fill={`url(#${id})`} stroke="none" />
      </g>
    </svg>
  )
}

/** العلامة الأصلية (جناحين + تاب): بتتعرض في شاشة التحميل بس. */
export function LogoMarkClassic() {
  return (
    <svg className="zmark" viewBox="0 0 52 36" aria-hidden="true">
      <path d="M2 7 31 2.5Q38 1.5 38 8.5V11L2 16Z" fill="#CCD0CF" />
      <path d="M7 19 38 14V22Q38 28 31 29L7 33Z" fill="#9BA8AB" />
      <path d="M41 9h5q5 0 5 5v8q0 5-5 5h-5Z" fill="#4A5C6A" />
    </svg>
  )
}

export function Logo({ className = '', classic = false }: { className?: string; classic?: boolean }) {
  return (
    <span className={`zlogo ${className}`} aria-hidden="true">
      {classic ? <LogoMarkClassic /> : <LogoMark />}
      <span className="zlogo-word"><span>RTX</span><b>SHOP</b></span>
    </span>
  )
}
