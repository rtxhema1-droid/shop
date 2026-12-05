/** Public address of the store. Used for canonical URLs, sitemap and social tags. */
export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || 'https://rtx-shop.vercel.app').replace(/\/+$/, '')
export const SITE_NAME = 'RTX SHOP'
export const SITE_TITLE = 'RTX SHOP | إلكترونيات وأدوات ومنتجات للبيت، كاش عند الاستلام في مصر'
export const SITE_DESCRIPTION =
  'RTX SHOP متجر إلكتروني مصري: إلكترونيات، أدوات وعدد، منتجات للبيت والأطفال والعناية والرياضة. الدفع كاش عند الاستلام وشحن لكل محافظات مصر.'

export const productPath = (id: string) => `/product/${encodeURIComponent(id)}`
export const clip = (text: unknown, max: number) => {
  const value = String(text ?? '').replace(/\s+/g, ' ').trim()
  return value.length > max ? `${value.slice(0, max - 1).trimEnd()}…` : value
}
