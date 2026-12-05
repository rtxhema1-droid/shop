/** لوجو RTX SHOP: علامة (جناحين + تاب) + الاسم. نفس الشكل في المقدمة والهيدر والفوتر. */
export function LogoMark() {
  return (
    <svg className="zmark" viewBox="0 0 52 36" aria-hidden="true">
      <path d="M2 8.7Q15 5.4 31 2.5Q38 1.5 38 8.5V11Q14 13.6 2 17.7Z" fill="#CCD0CF" />
      <path d="M7 20.5Q20 17 38 14V22Q38 28 31 29Q16 31.2 7 34.5Z" fill="#9BA8AB" />
      <path d="M41 6h5q5 0 5 5v8q0 5-5 5h-5Z" fill="#4A5C6A" />
    </svg>
  )
}

export function Logo({ className = '' }: { className?: string }) {
  return (
    <span className={`zlogo ${className}`} aria-hidden="true">
      <LogoMark />
      <span className="zlogo-word"><span>RTX</span><b>SHOP</b></span>
    </span>
  )
}
