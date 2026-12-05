import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { getCategories, getProductById } from '@/lib/marketplace'
import { money } from '@/lib/format'
import '../../landing.css'
import { ClearIntro } from '@/components/landing/clear-intro'
import { LogoMark } from '@/components/shop/logo'
import { SITE_NAME, SITE_URL, clip, productPath } from '@/lib/seo'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

type Params = { params: Promise<{ id: string }> }
type P = { id: string; name: string; description: string; priceCents: number; stock: number; categoryId: string | null; imageUrl: string | null }

async function load(id: string) {
  try {
    const product = (await getProductById(id)) as P | null
    if (!product) return null
    const categories = (await getCategories()) as Array<{ id: string; name: string; parentId: string | null }>
    const category = categories.find((item) => item.id === product.categoryId)
    const parent = category?.parentId ? categories.find((item) => item.id === category.parentId) : undefined
    return { product, categoryName: category ? (parent ? `${parent.name} › ${category.name}` : category.name) : '' }
  } catch {
    return null
  }
}

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const found = await load((await params).id)
  if (!found) return { title: 'منتج غير موجود', robots: { index: false } }
  const { product, categoryName } = found
  const title = `${product.name} | ${money(product.priceCents)}${categoryName ? ` | ${categoryName}` : ''}`
  const description = clip(`${product.name}${categoryName ? ` من قسم ${categoryName}` : ''} بسعر ${money(product.priceCents)}. ${product.description || ''} الدفع كاش عند الاستلام وشحن لكل محافظات مصر.`, 200)
  const url = productPath(product.id)
  const image = `/api/products/${product.id}/image`
  return {
    title,
    description,
    alternates: { canonical: url },
    openGraph: { title, description, url, type: 'website', siteName: SITE_NAME, locale: 'ar_EG', images: [{ url: image, alt: product.name }] },
    twitter: { card: 'summary_large_image', title, description, images: [image] },
  }
}

export default async function ProductPage({ params }: Params) {
  const found = await load((await params).id)
  if (!found) notFound()
  const { product, categoryName } = found
  const ld = {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: product.name,
    description: clip(product.description, 300) || undefined,
    image: `${SITE_URL}/api/products/${product.id}/image`,
    category: categoryName || undefined,
    offers: {
      '@type': 'Offer',
      url: `${SITE_URL}${productPath(product.id)}`,
      priceCurrency: 'EGP',
      price: (Number(product.priceCents) / 100).toFixed(2),
      availability: product.stock > 0 ? 'https://schema.org/InStock' : 'https://schema.org/OutOfStock',
    },
  }
  return (
    <main className="lp lp-product">
      <ClearIntro />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(ld).replace(/</g, '\\u003c') }} />
      <header className="lp-bar">
        <a href="/" className="lp-brand" aria-label="RTX SHOP"><LogoMark /><span><b>RTX</b> SHOP</span></a>
        <nav className="lp-bar-actions"><a href="/shop" className="lp-btn lp-btn-solid">شوف المتجر</a></nav>
      </header>
      <article className="lp-pdp">
        <div className="lp-pdp-img">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={`/api/products/${product.id}/image`} alt={product.name} />
        </div>
        <div className="lp-pdp-info">
          <p className="lp-kicker"><a href="/">{SITE_NAME}</a>{categoryName ? ` › ${categoryName}` : ''}</p>
          <h1>{product.name}</h1>
          <p className="lp-pdp-price"><b>{money(product.priceCents)}</b> <span>{product.stock > 0 ? 'متوفر' : 'نفد المخزون'}</span></p>
          {product.description ? <p className="lp-lead">{product.description}</p> : null}
          <p className="lp-kicker">الدفع كاش عند الاستلام وشحن لكل محافظات مصر.</p>
          <a href="/shop" className="lp-btn lp-btn-solid lp-btn-lg">افتح المتجر واطلب</a>
        </div>
      </article>
    </main>
  )
}
