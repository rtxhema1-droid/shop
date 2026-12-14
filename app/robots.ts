import type { MetadataRoute } from 'next'
import { SITE_URL } from '@/lib/seo'

export default function robots(): MetadataRoute.Robots {
  // /shop فيه بوابة الدخول ولوحة التحكم، و/api مسارات بيانات — مش مطلوب يتفهرسوا
  return { rules: [{ userAgent: '*', allow: '/', disallow: ['/shop', '/api'] }], sitemap: `${SITE_URL}/sitemap.xml`, host: SITE_URL }
}
