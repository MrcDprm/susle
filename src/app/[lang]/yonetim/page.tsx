import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { AdminLogin, AdminLogout } from '@/components/AdminLogin'
import { OrnamentIcon } from '@/components/Art'
import { adminKeyHash } from '@/lib/admin'
import { getDb } from '@/lib/db/client'
import { dict, isLang, localePath } from '@/lib/i18n'
import { isAdmin, ownedTreeKeys } from '@/lib/server'
import { LIST_LIMIT, siteStats } from '@/lib/stats'

export const metadata: Metadata = { title: 'Yönetim | Süsle', robots: { index: false, follow: false } }

const dateTime = new Intl.DateTimeFormat('tr-TR', { timeZone: 'Europe/Istanbul', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
const dayLabel = new Intl.DateTimeFormat('tr-TR', { timeZone: 'UTC', day: 'numeric' })
const rangeLabel = new Intl.DateTimeFormat('tr-TR', { timeZone: 'UTC', day: 'numeric', month: 'long' })

// Yönetici sayfası: toplam sayılar, son iki haftanın günlük grafiği ve ağaç listesi.
// Anahtar özeti ortamda tanımlı değilse sayfa yoktur; giriş yapılmamışsa yalnızca anahtar kutusu görünür.
export default async function AdminPage({ params }: { params: Promise<{ lang: string }> }) {
  const { lang } = await params
  if (!isLang(lang) || !adminKeyHash()) notFound()

  if (!(await isAdmin())) {
    return (
      <main className="admin">
        <AdminLogin />
      </main>
    )
  }

  const stats = await siteStats(await getDb())
  const names = dict('tr').ornaments
  const mine = new Set((await ownedTreeKeys()).map((o) => o.id))
  const peak = Math.max(1, ...stats.daily.map((d) => Math.max(d.trees, d.ornaments)))
  const cards: [string, number][] = [
    ['Ağaç', stats.trees],
    ['Süs', stats.ornaments],
    ['Süs asılmış ağaç', stats.treesWithOrnaments],
    ['Süslenmiş ağaç', stats.decorated],
    ['Paylaşılmış ağaç', stats.shared],
    ['Son 24 saatte ağaç', stats.treesLast24h],
    ['Son 24 saatte süs', stats.ornamentsLast24h],
  ]

  return (
    <main className="admin">
      <div className="admin-head">
        <h1>Süsle yönetim</h1>
        <AdminLogout />
      </div>

      <section className="admin-cards" aria-label="Toplamlar">
        {cards.map(([label, value]) => (
          <div key={label} className="admin-card">
            <b>{value}</b>
            <span>{label}</span>
          </div>
        ))}
      </section>

      <section aria-labelledby="gunler">
        <h2 id="gunler">Son 14 gün</h2>
        <p className="admin-legend">
          {rangeLabel.format(new Date(stats.daily[0].day))} ile {rangeLabel.format(new Date(stats.daily[stats.daily.length - 1].day))} arası, Türkiye saatiyle.
          <span className="key-tree" /> ağaç <span className="key-orn" /> süs
        </p>
        <div className="admin-days">
          {stats.daily.map((d) => (
            <div key={d.day} className="admin-day" title={`${d.trees} ağaç, ${d.ornaments} süs`}>
              <svg className="bars" viewBox="0 0 20 100" preserveAspectRatio="none" aria-hidden="true">
                <rect className="bar-tree" x={2} width={7} y={100 - (d.trees / peak) * 100} height={(d.trees / peak) * 100} />
                <rect className="bar-orn" x={11} width={7} y={100 - (d.ornaments / peak) * 100} height={(d.ornaments / peak) * 100} />
              </svg>
              <small>{dayLabel.format(new Date(d.day))}</small>
              <small className="nums">
                {d.trees}/{d.ornaments}
              </small>
            </div>
          ))}
        </div>
      </section>

      <section aria-labelledby="agaclar">
        <h2 id="agaclar">Ağaçlar</h2>
        <p className="admin-legend">
          Yeniden eskiye. Senin işaretli olanlar bu tarayıcıda sahibi olduğun ağaçlar. Süslerin listesinde mesaj metinleri yok. Paylaşım sayısı sahibin paylaşım düğmelerine basmasını sayar ve 1 Aralık'tan beri tutuluyor; daha eski ağaçlar paylaşılmadı görünebilir.
          {stats.list.length === LIST_LIMIT && ` Yalnızca son ${LIST_LIMIT} ağaç gösteriliyor.`}
        </p>
        <ul className="admin-list">
          {stats.list.map((t) => (
            <li key={t.id}>
              <a href={localePath(t.lang === 'en' ? 'en' : 'tr', `/a/${t.id}`)} target="_blank" rel="noreferrer" className="admin-name">
                {t.name}
              </a>
              <span className="admin-meta">
                {dateTime.format(new Date(t.createdAt))} · {t.lang.toUpperCase()}
                {mine.has(t.id) && <span className="admin-tag mine">senin</span>}
                {t.decorated && <span className="admin-tag">süslendi</span>}
                {t.hasNote && <span className="admin-tag">not var</span>}
                {!t.accepting && <span className="admin-tag off">süse kapalı</span>}
                {t.shares > 0 ? <span className="admin-tag">{t.shares} paylaşım</span> : <span className="admin-tag off">paylaşılmadı</span>}
              </span>
              <span className="admin-count">
                <b>{t.ornaments}</b> süs
                {t.ornaments > 0 && <small> · {t.publicOrnaments} herkese açık</small>}
                {t.lastOrnamentAt && <small> · son süs {dateTime.format(new Date(t.lastOrnamentAt))}</small>}
              </span>
              {t.hung.length > 0 && (
                <details className="admin-orns">
                  <summary>Süsleri gör</summary>
                  <ul>
                    {t.hung.map((o, i) => (
                      <li key={i}>
                        <span className="admin-orn-icon">
                          <OrnamentIcon kind={o.kind} />
                        </span>
                        <span className="admin-orn-who">
                          <b>{o.authorName ?? 'Anonim'}</b>
                          <small>{names[o.kind] ?? 'Süs'}</small>
                        </span>
                        <span className="admin-orn-when">
                          {dateTime.format(new Date(o.createdAt))}
                          <span className={`admin-tag ${o.isPublic ? '' : 'off'}`}>{o.isPublic ? 'herkese açık' : 'gizli'}</span>
                        </span>
                      </li>
                    ))}
                  </ul>
                </details>
              )}
            </li>
          ))}
        </ul>
      </section>
    </main>
  )
}
