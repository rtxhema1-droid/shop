/** لوجو RTX SHOP: علامة (جناحين + تاب) + الاسم. نفس الشكل في المقدمة والهيدر والفوتر. */
export function LogoMark() {
  return (
    <svg className="zmark" viewBox="0 0 52 41" aria-hidden="true">
      <path d="M2 13.5Q14 6.3 31 2.5Q38 1.5 38 8.5V11Q13 14.3 2 22Z" fill="#CCD0CF" />
      <path d="M7 25Q20 18.6 38 14V22Q38 28 31 29Q15 30.6 7 39.5Z" fill="#9BA8AB" />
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
