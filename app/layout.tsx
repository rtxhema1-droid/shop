import type { Metadata, Viewport } from 'next'
import { headers } from 'next/headers'
import { Cairo, El_Messiri, Instrument_Serif } from 'next/font/google'
import './globals.css'
import './rtx-hema.css'
import './rtx-nova.css'
import './rtx-zenin.css'
import { IconDefs } from '@/components/rtx3d/icon-defs'
import { LangProvider } from '@/components/shop/i18n'
import { SITE_DESCRIPTION, SITE_NAME, SITE_TITLE, SITE_URL } from '@/lib/seo'

const cairo = Cairo({ subsets: ['arabic', 'latin'], display: 'swap', variable: '--font-cairo' })
// خط العناوين: Instrument Serif للإنجليزي + El Messiri للعربي (بيتبدّلوا لوحدهم حسب الحرف)
const serif = Instrument_Serif({ subsets: ['latin'], weight: '400', style: ['normal', 'italic'], display: 'swap', variable: '--font-serif' })
const messiri = El_Messiri({ subsets: ['arabic', 'latin'], weight: ['500', '700'], display: 'swap', variable: '--font-messiri' })

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: SITE_TITLE,
  description: SITE_DESCRIPTION,
  applicationName: SITE_NAME,
  keywords: ['RTX SHOP', 'متجر إلكتروني مصر', 'كاش عند الاستلام', 'شحن لكل محافظات مصر', 'إلكترونيات', 'أدوات وعدد'],
  alternates: { canonical: '/' },
  robots: { index: true, follow: true },
  icons: { icon: '/icon.svg' },
  openGraph: {
    title: SITE_TITLE,
    description: SITE_DESCRIPTION,
    url: '/',
    locale: 'ar_EG',
    alternateLocale: ['en_US'],
    type: 'website',
    siteName: SITE_NAME,
  },
  twitter: { card: 'summary', title: SITE_TITLE, description: SITE_DESCRIPTION },
}

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: '#06141B',
}

// بيتنفّذ قبل أول رسم: اللغة المحفوظة (اتجاه الصفحة) + علامة «مدخل المتجر» عشان المتجر ميظهرش لحظة قبل الشتر
const bootScript = `try{var d=document.documentElement;d.dataset.theme='dark';d.dataset.intro='1';d.dataset.zi='1';if(localStorage.getItem('rtx-lang')==='en'){d.lang='en';d.dir='ltr'}}catch(e){document.documentElement.dataset.theme='dark';document.documentElement.dataset.intro='1';document.documentElement.dataset.zi='1'}`

export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  // nonce بيتولّد لكل طلب في proxy.ts وبيتحط في CSP
  const nonce = (await headers()).get('x-nonce') ?? undefined
  return (
    <html lang="ar" dir="rtl" className={`${cairo.variable} ${serif.variable} ${messiri.variable}`} data-theme="dark" data-fx="off" suppressHydrationWarning>
      <head>
        <script nonce={nonce} dangerouslySetInnerHTML={{ __html: bootScript }} />
      </head>
      <body>
        <IconDefs />
        <LangProvider>{children}</LangProvider>
      </body>
    </html>
  )
}
