/** @type {import('next').NextConfig} */
const nextConfig = {
  poweredByHeader: false,
  serverExternalPackages: ['pg', 'sharp'],
  // محمّل مخصص: بيختار 480/800/1200 من مسار الصور (WebP) من غير خدمة تحسين خارجية
  images: {
    loader: 'custom',
    loaderFile: './lib/image-loader.ts',
    deviceSizes: [360, 480, 640, 768, 1024, 1280],
    imageSizes: [64, 96, 128, 256],
  },
  async redirects() {
    // rtx-shop.vercel.app بقى نسخة احتياطية: أي حد معاه اللينك القديم يتحول على الرابط الجديد
    // بنفس المسار. الشرط على الـ host عشان الرابط الجديد ما يعملش redirect لنفسه.
    return [
      {
        source: '/:path*',
        has: [{ type: 'host', value: 'rtx-shop.vercel.app' }],
        destination: 'https://shop.rtx-shop.workers.dev/:path*',
        permanent: true,
      },
    ]
  },
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains' },
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'Cross-Origin-Opener-Policy', value: 'same-origin' },
          { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
        ],
      },
    ]
  },
}

export default nextConfig
