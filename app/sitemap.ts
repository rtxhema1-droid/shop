import type { MetadataRoute } from 'next'
import { getPublicProducts } from '@/lib/marketplace'
import { SITE_URL, productPath } from '@/lib/seo'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const home: MetadataRoute.Sitemap = [{ url: `${SITE_URL}/`, changeFrequency: 'daily', priority: 1 }]
  try {
    const products = (await getPublicProducts()) as Array<{ id: string; updatedAt?: string }>
    return [
      ...home,
      ...products.map((product) => {
        const modified = product.updatedAt ? new Date(product.updatedAt) : undefined
        return { url: `${SITE_URL}${productPath(product.id)}`, lastModified: modified && !Number.isNaN(modified.getTime()) ? modified : undefined, changeFrequency: 'weekly' as const, priority: 0.7 }
      }),
    ]
  } catch {
    return home // database not reachable: still serve a valid sitemap
  }
}
