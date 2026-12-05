import type { Metadata } from 'next'
import { Landing } from '@/components/landing/landing'
import { DbNotConfiguredError } from '@/lib/db'
import { getCategories, getPublicProducts } from '@/lib/marketplace'
import { getCurrentUser } from '@/lib/store'
import ShopPage from './shop/page'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export const metadata: Metadata = { alternates: { canonical: '/' } }

type Category = { id: string; name: string; parentId: string | null }
type Item = { id: string; name: string; priceCents: number; oldPriceCents: number | null; stock: number; categoryId: string | null; imageUrl: string | null }

export default async function HomePage() {
  try {
    // اللي مسجّل دخول (مالك / تاجر / عميل) بيدخل المتجر زي الأول
    if (await getCurrentUser()) return ShopPage()
    const [categories, products] = await Promise.all([getCategories() as Promise<Category[]>, getPublicProducts() as Promise<Item[]>])
    const data = JSON.parse(
      JSON.stringify({
        categories: categories.map((c) => ({ id: c.id, name: c.name, parentId: c.parentId })),
        products: products.map((p) => ({ id: p.id, name: p.name, priceCents: Number(p.priceCents), oldPriceCents: p.oldPriceCents == null ? null : Number(p.oldPriceCents), stock: Number(p.stock), categoryId: p.categoryId, imageUrl: p.imageUrl })),
      }),
    )
    return <Landing categories={data.categories} products={data.products} />
  } catch (error) {
    if (error instanceof DbNotConfiguredError) return ShopPage()
    throw error
  }
}
