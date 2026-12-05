'use client'

import Image from 'next/image'
import Link from 'next/link'
import { useEffect, useMemo, useRef, useState, type PointerEvent } from 'react'
import { ArrowLeft, MessageCircle, ShoppingBag } from 'lucide-react'
import { PROMISE, PROMISE_SUB, STORE_NAME } from '@/lib/config'
import { money, whatsappLink } from '@/lib/format'
import { productPath } from '@/lib/seo'
import { LogoMark } from '../shop/logo'
import '../../app/landing.css'

export type LandingCategory = { id: string; name: string; parentId: string | null }
export type LandingProduct = { id: string; name: string; priceCents: number; oldPriceCents: number | null; stock: number; categoryId: string | null; imageUrl: string | null }

const SHOP_HREF = '/shop'

function Pic({ product, sizes, priority = false }: { product: LandingProduct; sizes: string; priority?: boolean }) {
  if (!product.imageUrl) return <span className="lp-noimg" aria-hidden="true" />
  return <Image src={product.imageUrl} alt={product.name} fill sizes={sizes} className="lp-img" priority={priority} loading={priority ? undefined : 'lazy'} />
}

/** ميل خفيف ناحية المؤشر (ماوس بس). على الموبايل الكارت ثابت. */
function tilt(event: PointerEvent<HTMLElement>) {
  if (event.pointerType !== 'mouse') return
  const el = event.currentTarget
  const r = el.getBoundingClientRect()
  const x = (event.clientX - r.left) / r.width - 0.5
  const y = (event.clientY - r.top) / r.height - 0.5
  el.style.setProperty('--ry', `${(x * 12).toFixed(2)}deg`)
  el.style.setProperty('--rx', `${(-y * 12).toFixed(2)}deg`)
}
function untilt(event: PointerEvent<HTMLElement>) {
  event.currentTarget.style.setProperty('--ry', '0deg')
  event.currentTarget.style.setProperty('--rx', '0deg')
}

export function Landing({ categories, products }: { categories: LandingCategory[]; products: LandingProduct[] }) {
  const [cat, setCat] = useState<string | null>(null)
  const root = useRef<HTMLDivElement>(null)

  // الصفحة دي مفيهاش شتر المقدمة، فبنشيل علامات الإخفاء بتاعتها (من السكريبت في الـ layout)
  useEffect(() => {
    const d = document.documentElement
    delete d.dataset.intro
    delete d.dataset.zi
    d.classList.add('lp-js')
    const nodes = Array.from(root.current?.querySelectorAll<HTMLElement>('.lp-reveal') ?? [])
    if (!('IntersectionObserver' in window)) {
      nodes.forEach((n) => n.classList.add('lp-in'))
      return () => d.classList.remove('lp-js')
    }
    const io = new IntersectionObserver(
      (entries) => entries.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('lp-in'); io.unobserve(e.target) } }),
      { rootMargin: '0px 0px -8% 0px', threshold: 0.08 },
    )
    nodes.forEach((n) => io.observe(n))
    return () => { io.disconnect(); d.classList.remove('lp-js') }
  }, [cat])

  const top = useMemo(() => categories.filter((c) => !c.parentId), [categories])
  const family = useMemo(() => {
    if (!cat) return null
    const ids = new Set([cat])
    categories.forEach((c) => c.parentId === cat && ids.add(c.id))
    return ids
  }, [cat, categories])
  const counts = useMemo(() => {
    const map = new Map<string, number>()
    for (const t of top) {
      const ids = new Set([t.id, ...categories.filter((c) => c.parentId === t.id).map((c) => c.id)])
      map.set(t.id, products.filter((p) => p.categoryId && ids.has(p.categoryId)).length)
    }
    return map
  }, [top, categories, products])
  const shown = useMemo(() => (family ? products.filter((p) => p.categoryId && family.has(p.categoryId)) : products), [family, products])
  const stack = useMemo(() => {
    const withImg = products.filter((p) => p.imageUrl)
    return [...withImg.filter((p) => p.stock > 0), ...withImg.filter((p) => p.stock <= 0)].slice(0, 3)
  }, [products])

  return (
    <div className="lp" ref={root}>
      <header className="lp-bar">
        <Link href="/" className="lp-brand" aria-label="RTX SHOP">
          <LogoMark />
          <span><b>RTX</b> SHOP</span>
        </Link>
        <nav className="lp-bar-actions">
          <Link href={SHOP_HREF} className="lp-btn lp-btn-ghost">تسجيل</Link>
          <Link href={`${SHOP_HREF}#signup`} className="lp-btn lp-btn-ghost">إنشاء حساب</Link>
          <Link href={SHOP_HREF} className="lp-btn lp-btn-solid">شوف المتجر <ArrowLeft aria-hidden="true" /></Link>
        </nav>
      </header>

      <main>
        <section className="lp-hero">
          <div className="lp-hero-glow" aria-hidden="true" />
          <div className="lp-hero-copy">
            <p className="lp-kicker">{PROMISE} · {PROMISE_SUB}</p>
            <h1 className="lp-title">RTX <span>SHOP</span></h1>
            <p className="lp-lead">إلكترونيات وأدوات ومنتجات للبيت بأسعار واضحة. اتفرج على المنتجات، وادخل المتجر واطلب بكل سهولة.</p>
            <div className="lp-cta">
              <Link href={SHOP_HREF} className="lp-btn lp-btn-solid lp-btn-lg">شوف المتجر <ArrowLeft aria-hidden="true" /></Link>
              <a href="#products" className="lp-btn lp-btn-ghost lp-btn-lg">اتفرج على المنتجات</a>
            </div>
          </div>
          {stack.length > 0 && (
            <div className="lp-stage" aria-hidden="true">
              <div className="lp-lamp" />
              {stack.map((p, i) => (
                <div key={p.id} className={`lp-float lp-float-${i}`}>
                  <div className="lp-float-card">
                    <div className="lp-float-img"><Pic product={p} sizes="(max-width: 700px) 46vw, 280px" priority /></div>
                    <div className="lp-float-meta"><span>{p.name}</span><b>{money(p.priceCents)}</b></div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="lp-section" id="products" aria-labelledby="lp-products-h">
          <div className="lp-head lp-reveal">
            <h2 id="lp-products-h">المنتجات</h2>
            <p>{products.length} منتج، والأسعار بالجنيه المصري.</p>
          </div>
          {top.length > 1 && (
            <div className="lp-chips lp-reveal" role="toolbar" aria-label="الأقسام">
              <button type="button" className={`lp-chip ${cat === null ? 'on' : ''}`} onClick={() => setCat(null)}>الكل <small>{products.length}</small></button>
              {top.filter((t) => (counts.get(t.id) ?? 0) > 0).map((t) => (
                <button key={t.id} type="button" className={`lp-chip ${cat === t.id ? 'on' : ''}`} onClick={() => setCat(t.id)}>{t.name} <small>{counts.get(t.id)}</small></button>
              ))}
            </div>
          )}
          {shown.length === 0 ? (
            <p className="lp-empty">مفيش منتجات في القسم ده دلوقتي.</p>
          ) : (
            <ul className="lp-grid">
              {shown.map((p) => (
                <li key={p.id} className="lp-reveal">
                  <Link href={productPath(p.id)} className="lp-card" onPointerMove={tilt} onPointerLeave={untilt}>
                    <span className="lp-card-img">
                      <Pic product={p} sizes="(max-width: 700px) 46vw, (max-width: 1100px) 30vw, 260px" />
                      {p.stock <= 0 && <em className="lp-badge">نفد المخزون</em>}
                      {p.stock > 0 && p.oldPriceCents && p.oldPriceCents > p.priceCents && <em className="lp-badge lp-badge-sale">-{Math.round((1 - p.priceCents / p.oldPriceCents) * 100)}%</em>}
                    </span>
                    <span className="lp-card-body">
                      <strong>{p.name}</strong>
                      <span className="lp-price"><b>{money(p.priceCents)}</b>{p.oldPriceCents && p.oldPriceCents > p.priceCents ? <s>{money(p.oldPriceCents)}</s> : null}</span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="lp-band lp-reveal">
          <div>
            <h2>جاهز تطلب؟</h2>
            <p>ادخل المتجر، سجّل بحسابك، وكمّل الطلب. {PROMISE}.</p>
          </div>
          <Link href={SHOP_HREF} className="lp-btn lp-btn-solid lp-btn-lg"><ShoppingBag aria-hidden="true" /> شوف المتجر</Link>
        </section>
      </main>

      <footer className="lp-foot">
        <span>{PROMISE} · {PROMISE_SUB}</span>
        <a href={whatsappLink(`أهلاً ${STORE_NAME}، عندي سؤال عن منتجاتكم`)} target="_blank" rel="noopener noreferrer"><MessageCircle aria-hidden="true" /> واتساب</a>
      </footer>
    </div>
  )
}
