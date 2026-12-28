'use client'

import { useRouter } from 'next/navigation'
import { useEffect, useRef, useState, useTransition } from 'react'
import { dict, type Lang } from '@/lib/i18n'

const UNITS = {
  tr: ['gün', 'saat', 'dk', 'sn'],
  en: ['days', 'hrs', 'min', 'sec'],
}

function parts(ms: number): number[] {
  const s = Math.max(0, Math.floor(ms / 1000))
  return [Math.floor(s / 86400), Math.floor((s % 86400) / 3600), Math.floor((s % 3600) / 60), s % 60]
}

// Yenileme sonuç vermezse yeniden denenir. Aralık her denemede uzar ve küçük bir rastgele pay eklenir;
// gece yarısı yavaşlayan sunucuya bütün telefonlar aynı anda yüklenmez.
const RETRY_MS = 2000
const MAX_RETRY_MS = 30000

function retryDelay(tries: number): number {
  if (tries === 0) return 0
  return Math.min(RETRY_MS * 2 ** (tries - 1), MAX_RETRY_MS) + Math.random() * 1000
}

// Saniyesi saniyesine geri sayım. İlk çizimde sunucunun saati kullanılır,
// böylece sunucu ve tarayıcı aynı sayıları üretir.
// Kilidi sunucunun saati açar. Telefonun saati ileriyse sayaç erken biter ve sayfa kilitli gelir;
// o yanıttaki sunucu saatiyle aradaki fark düzeltilir, sayaç kalan süreden devam eder.
export function Countdown({ lang, revealAt, nowMs }: { lang: Lang; revealAt: string; nowMs: number }) {
  const t = dict(lang)
  const router = useRouter()
  const target = new Date(revealAt).getTime()
  const [now, setNow] = useState(nowMs)
  const offset = useRef(0)
  const lastServerNow = useRef(nowMs)
  const tries = useRef(0)
  const [pending, start] = useTransition()

  useEffect(() => {
    // Fark yalnızca daha yeni bir sunucu yanıtı gelince hesaplanır. İlk değer ve geriye giden değer
    // kullanılmaz: geri tuşuyla dönülen sayfada eski kalmış olabilir ve sayacı geciktirir.
    if (nowMs > lastServerNow.current) {
      lastServerNow.current = nowMs
      offset.current = nowMs - Date.now()
    }
    const tick = () => setNow(Date.now() + offset.current)
    tick()
    const timer = setInterval(tick, 1000)
    return () => clearInterval(timer)
  }, [nowMs])

  const left = target - now
  const due = left <= 0
  useEffect(() => {
    if (!due) {
      tries.current = 0
      return
    }
    // Yeni yenileme bekleyen yanıtı geçersiz kılar; bu yüzden önceki bitmeden yenisi başlatılmaz.
    if (pending) return
    const timer = setTimeout(() => {
      tries.current += 1
      start(() => router.refresh())
    }, retryDelay(tries.current))
    return () => clearTimeout(timer)
  }, [due, pending, router])

  const [d, h, m, s] = parts(left)
  const minuteParts = parts(left + 59999)
  return (
    <div className="countdown">
      <p className="sr-only">{t.tree.countdown(minuteParts[0], minuteParts[1], minuteParts[2])}</p>
      <div className="chips" aria-hidden="true">
        {[d, h, m, s].map((v, i) => (
          <span key={i} className="chip">
            <b>{String(v).padStart(2, '0')}</b>
            <small>{UNITS[lang][i]}</small>
          </span>
        ))}
      </div>
    </div>
  )
}
