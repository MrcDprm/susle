import { sql } from 'drizzle-orm'
import { rowsOf, type Db } from './db/client'
import { DEFAULT_LOOK } from './look'

// Yönetici sayfası için sayılar ve süs dökümü. Mesaj metinleri sorguya hiç girmez:
// 1 Ocak kilidi bu sayfada da geçerli. Sahibin anahtarı ve IP özetleri de seçilmez.
// Yazan adları zaten ağaçta herkese görünüyor; dökümde onlar ve süsün türü, zamanı var.

export type StatOrnament = { kind: number; authorName: string | null; isPublic: boolean; createdAt: string }

export type StatTree = {
  id: string
  name: string
  lang: string
  createdAt: string
  accepting: boolean
  decorated: boolean
  hasNote: boolean
  ornaments: number
  publicOrnaments: number
  lastOrnamentAt: string | null
  shares: number
  hung: StatOrnament[]
}

export type SiteStats = {
  trees: number
  ornaments: number
  treesWithOrnaments: number
  decorated: number
  shared: number
  treesLast24h: number
  ornamentsLast24h: number
  // Türkiye saatine göre son 14 gün, eskiden yeniye.
  daily: { day: string; trees: number; ornaments: number }[]
  list: StatTree[]
}

export const LIST_LIMIT = 500
const ORNAMENT_LIMIT = 20000
const DAYS = 14

const iso = (v: unknown) => new Date(v as string).toISOString()

export async function siteStats(db: Db, now = new Date()): Promise<SiteStats> {
  // Ağaç açılırken varsayılan görünüm de kaydedildiği için süslenmiş sayılmak için varsayılandan farklı olmalı.
  const plain = JSON.stringify(DEFAULT_LOOK)
  const since = new Date(now.getTime() - 86400 * 1000).toISOString()
  const totals = rowsOf<Record<string, unknown>>(
    await db.execute(sql`
      SELECT
        (SELECT count(*) FROM trees) AS trees,
        (SELECT count(*) FROM ornaments) AS ornaments,
        (SELECT count(DISTINCT tree_id) FROM ornaments) AS trees_with_ornaments,
        (SELECT count(*) FROM trees WHERE look::text <> '{}' AND look <> ${plain}::jsonb) AS decorated,
        (SELECT count(*) FROM trees WHERE shares > 0) AS shared,
        (SELECT count(*) FROM trees WHERE created_at > ${since}) AS trees_last_24h,
        (SELECT count(*) FROM ornaments WHERE created_at > ${since}) AS ornaments_last_24h
    `),
  )[0]

  // Türkiye yıl boyu UTC+3; gün sınırı bu yüzden üç saat kaydırılarak hesaplanır.
  const start = new Date(now.getTime() + 3 * 3600 * 1000)
  start.setUTCHours(0, 0, 0, 0)
  start.setUTCDate(start.getUTCDate() - (DAYS - 1))
  const firstDay = start.toISOString().slice(0, 10)
  const perDay = rowsOf<{ day: unknown; trees: unknown; ornaments: unknown }>(
    await db.execute(sql`
      SELECT day, sum(t) AS trees, sum(o) AS ornaments FROM (
        SELECT ((created_at + interval '3 hours') AT TIME ZONE 'UTC')::date AS day, 1 AS t, 0 AS o FROM trees
        UNION ALL
        SELECT ((created_at + interval '3 hours') AT TIME ZONE 'UTC')::date AS day, 0 AS t, 1 AS o FROM ornaments
      ) x
      WHERE day >= ${firstDay}::date
      GROUP BY day
    `),
  )
  const byDay = new Map(perDay.map((r) => [String(r.day instanceof Date ? r.day.toISOString() : r.day).slice(0, 10), r]))
  const daily = Array.from({ length: DAYS }, (_, i) => {
    const d = new Date(start.getTime() + i * 86400 * 1000).toISOString().slice(0, 10)
    const r = byDay.get(d)
    return { day: d, trees: Number(r?.trees ?? 0), ornaments: Number(r?.ornaments ?? 0) }
  })

  const list = rowsOf<Record<string, unknown>>(
    await db.execute(sql`
      SELECT t.id, t.name, t.lang, t.created_at, t.accepting, t.shares,
        (t.look::text <> '{}' AND t.look <> ${plain}::jsonb) AS decorated,
        (t.note IS NOT NULL) AS has_note,
        count(o.id) AS ornaments,
        count(o.id) FILTER (WHERE o.is_public) AS public_ornaments,
        max(o.created_at) AS last_ornament_at
      FROM trees t
      LEFT JOIN ornaments o ON o.tree_id = t.id
      GROUP BY t.id
      ORDER BY t.created_at DESC
      LIMIT ${LIST_LIMIT}
    `),
  ).map((r) => ({
    id: String(r.id),
    name: String(r.name),
    lang: String(r.lang),
    createdAt: iso(r.created_at),
    accepting: Boolean(r.accepting),
    decorated: Boolean(r.decorated),
    hasNote: Boolean(r.has_note),
    ornaments: Number(r.ornaments),
    publicOrnaments: Number(r.public_ornaments),
    lastOrnamentAt: r.last_ornament_at ? iso(r.last_ornament_at) : null,
    shares: Number(r.shares),
    hung: [] as StatOrnament[],
  }))

  // Listedeki ağaçların süsleri, en yeni en üstte.
  const hung = rowsOf<Record<string, unknown>>(
    await db.execute(sql`
      SELECT o.tree_id, o.kind, o.author_name, o.is_public, o.created_at
      FROM ornaments o
      WHERE o.tree_id IN (SELECT id FROM trees ORDER BY created_at DESC LIMIT ${LIST_LIMIT})
      ORDER BY o.created_at DESC
      LIMIT ${ORNAMENT_LIMIT}
    `),
  )
  const byTree = new Map(list.map((t) => [t.id, t]))
  for (const r of hung) {
    byTree.get(String(r.tree_id))?.hung.push({
      kind: Number(r.kind),
      authorName: r.author_name === null ? null : String(r.author_name),
      isPublic: Boolean(r.is_public),
      createdAt: iso(r.created_at),
    })
  }

  return {
    trees: Number(totals.trees),
    ornaments: Number(totals.ornaments),
    treesWithOrnaments: Number(totals.trees_with_ornaments),
    decorated: Number(totals.decorated),
    shared: Number(totals.shared),
    treesLast24h: Number(totals.trees_last_24h),
    ornamentsLast24h: Number(totals.ornaments_last_24h),
    daily,
    list,
  }
}
