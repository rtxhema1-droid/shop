'use client'

import { useEffect } from 'react'

/** الصفحات العامة مفيهاش شتر المقدمة، فبنشيل علامات الإخفاء اللي السكريبت في الـ layout بيحطها */
export function ClearIntro() {
  useEffect(() => {
    const d = document.documentElement
    delete d.dataset.intro
    delete d.dataset.zi
  }, [])
  return null
}
