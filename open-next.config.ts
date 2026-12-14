import { defineCloudflareConfig } from '@opennextjs/cloudflare'

// إعداد OpenNext للنشر على Cloudflare Workers.
// الكاش الافتراضي (in-memory) كفاية للمتجر؛ لو احتجنا ISR دائم نضيف R2 هنا.
export default defineCloudflareConfig({})
