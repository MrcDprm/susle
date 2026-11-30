import { beforeEach, describe, expect, it } from 'vitest'
import { adminToken, checkAdminKey, isAdminToken } from '@/lib/admin'
import type { Db } from '@/lib/db/client'
import { openLocalDb } from '@/lib/db/local'
import { sha256 } from '@/lib/ids'
import { siteStats } from '@/lib/stats'
import { addShare, createTree, hangOrnament, updateLook } from '@/lib/trees'
import { DEFAULT_LOOK } from '@/lib/look'

const KEY = 'deneme-anahtari-en-az-yirmi-dort-karakter'
const HASH = sha256(KEY)

describe('yönetici anahtarı', () => {
  it('yalnızca doğru anahtarı kabul eder', () => {
    expect(checkAdminKey(KEY, HASH)).toBe(true)
    expect(checkAdminKey(KEY + 'x', HASH)).toBe(false)
    expect(checkAdminKey('', HASH)).toBe(false)
  })

  it('özet tanımlı değilse hiçbir anahtar geçmez', () => {
    expect(checkAdminKey(KEY, null)).toBe(false)
    expect(isAdminToken(adminToken(HASH), null)).toBe(false)
  })

  it('çok kısa ya da çok uzun anahtarı denemeden reddeder', () => {
    const short = 'kisa'
    expect(checkAdminKey(short, sha256(short))).toBe(false)
    const long = 'a'.repeat(201)
    expect(checkAdminKey(long, sha256(long))).toBe(false)
  })

  it('çerez imzası anahtarın kendisi değildir ve anahtar değişince geçersiz olur', () => {
    const token = adminToken(HASH)
    expect(token).not.toBe(HASH)
    expect(token).not.toContain(KEY)
    expect(isAdminToken(token, HASH)).toBe(true)
    expect(isAdminToken(token, sha256('baska-bir-anahtar-yirmi-dort-karakter'))).toBe(false)
    expect(isAdminToken('zz', HASH)).toBe(false)
    expect(isAdminToken(undefined, HASH)).toBe(false)
  })
})

describe('yönetim istatistikleri', () => {
  let db: Db
  beforeEach(async () => {
    db = await openLocalDb()
  })

  it('toplamları, günleri ve ağaç listesini sayar', async () => {
    const now = new Date('2026-12-10T12:00:00Z')
    const a = await createTree(db, { name: 'Ayşe', style: 0, lang: 'tr' }, new Date('2026-12-10T08:00:00Z'))
    const b = await createTree(db, { name: 'Bora', style: 1, lang: 'en' }, new Date('2026-12-01T08:00:00Z'))
    await updateLook(db, a.id, { style: 2, look: { ...DEFAULT_LOOK, scene: 3 }, note: 'Sevgiyle' })
    const msg = { treeId: a.id, kind: 1, ipHash: 'h', authorName: 'Can' }
    await hangOrnament(db, { ...msg, body: 'gizli mesaj', isPublic: false }, new Date('2026-12-10T09:00:00Z'))
    await hangOrnament(db, { ...msg, body: 'açık mesaj', isPublic: true }, new Date('2026-12-10T10:00:00Z'))

    const s = await siteStats(db, now)
    expect(s).toMatchObject({ trees: 2, ornaments: 2, treesWithOrnaments: 1, decorated: 1, treesLast24h: 1, ornamentsLast24h: 2 })
    expect(s.daily).toHaveLength(14)
    expect(s.daily.at(-1)).toEqual({ day: '2026-12-10', trees: 1, ornaments: 2 })
    expect(s.daily.find((d) => d.day === '2026-12-01')).toEqual({ day: '2026-12-01', trees: 1, ornaments: 0 })
    expect(s.list.map((t) => t.name)).toEqual(['Ayşe', 'Bora'])
    expect(s.list[0]).toMatchObject({ id: a.id, ornaments: 2, publicOrnaments: 1, decorated: true, hasNote: true })
    expect(s.list[1]).toMatchObject({ id: b.id, ornaments: 0, lastOrnamentAt: null })
  })

  it('Türkiye saatiyle gece yarısından sonra asılan süsü ertesi güne yazar', async () => {
    const t = await createTree(db, { name: 'Gece', style: 0, lang: 'tr' }, new Date('2026-12-09T20:00:00Z'))
    // UTC 21:30, Türkiye'de 10 Aralık 00:30.
    await hangOrnament(db, { treeId: t.id, kind: 0, ipHash: 'h', authorName: null, body: 'x', isPublic: false }, new Date('2026-12-09T21:30:00Z'))
    const s = await siteStats(db, new Date('2026-12-10T12:00:00Z'))
    expect(s.daily.find((d) => d.day === '2026-12-09')).toMatchObject({ trees: 1, ornaments: 0 })
    expect(s.daily.find((d) => d.day === '2026-12-10')).toMatchObject({ trees: 0, ornaments: 1 })
  })

  it('süs dökümünde yazan, tür ve zaman var; mesaj metni, IP özeti ve sahip anahtarı yok', async () => {
    const t = await createTree(db, { name: 'Kilit', style: 0, lang: 'tr' }, new Date('2026-12-05T08:00:00Z'))
    const base = { treeId: t.id, ipHash: 'ozet-degeri' }
    await hangOrnament(db, { ...base, kind: 7, authorName: 'Elif', body: 'GIZLI-METIN', isPublic: false }, new Date('2026-12-05T09:00:00Z'))
    await hangOrnament(db, { ...base, kind: 3, authorName: null, body: 'ACIK-METIN', isPublic: true }, new Date('2026-12-06T09:00:00Z'))
    const stats = await siteStats(db, new Date('2026-12-10T12:00:00Z'))
    expect(stats.list[0].hung).toEqual([
      { kind: 3, authorName: null, isPublic: true, createdAt: '2026-12-06T09:00:00.000Z' },
      { kind: 7, authorName: 'Elif', isPublic: false, createdAt: '2026-12-05T09:00:00.000Z' },
    ])
    const text = JSON.stringify(stats)
    expect(text).not.toContain('GIZLI-METIN')
    expect(text).not.toContain('ACIK-METIN')
    expect(text).not.toContain('ozet-degeri')
    expect(text).not.toMatch(/owner|hash|body/i)
  })

  it('varsayılan görünümle açılan ağaç süslenmiş sayılmaz', async () => {
    await createTree(db, { name: 'Sade', style: 0, lang: 'tr', look: DEFAULT_LOOK }, new Date('2026-12-05T08:00:00Z'))
    await createTree(db, { name: 'Süslü', style: 0, lang: 'tr', look: { ...DEFAULT_LOOK, sky: 2 } }, new Date('2026-12-05T09:00:00Z'))
    const s = await siteStats(db, new Date('2026-12-10T12:00:00Z'))
    expect(s.decorated).toBe(1)
    expect(Object.fromEntries(s.list.map((t) => [t.name, t.decorated]))).toEqual({ Sade: false, Süslü: true })
  })

  it('paylaşım sayacı artar, paylaşılmış ağaçlar ayrıca sayılır', async () => {
    const a = await createTree(db, { name: 'Paylaşılan', style: 0, lang: 'tr' }, new Date('2026-12-05T08:00:00Z'))
    await createTree(db, { name: 'Bekleyen', style: 0, lang: 'tr' }, new Date('2026-12-06T08:00:00Z'))
    await addShare(db, a.id)
    await addShare(db, a.id)
    const s = await siteStats(db, new Date('2026-12-10T12:00:00Z'))
    expect(s.shared).toBe(1)
    expect(Object.fromEntries(s.list.map((t) => [t.name, t.shares]))).toEqual({ Paylaşılan: 2, Bekleyen: 0 })
  })

  it('süsler kendi ağaçlarının altına dağıtılır', async () => {
    const a = await createTree(db, { name: 'A', style: 0, lang: 'tr' }, new Date('2026-12-05T08:00:00Z'))
    const b = await createTree(db, { name: 'B', style: 0, lang: 'tr' }, new Date('2026-12-06T08:00:00Z'))
    const o = { ipHash: 'h', body: 'x', isPublic: false }
    await hangOrnament(db, { ...o, treeId: a.id, kind: 1, authorName: 'Ali' }, new Date('2026-12-07T08:00:00Z'))
    await hangOrnament(db, { ...o, treeId: b.id, kind: 2, authorName: 'Bade' }, new Date('2026-12-07T09:00:00Z'))
    await hangOrnament(db, { ...o, treeId: b.id, kind: 4, authorName: 'Bade' }, new Date('2026-12-07T10:00:00Z'))
    const { list } = await siteStats(db, new Date('2026-12-10T12:00:00Z'))
    const byName = Object.fromEntries(list.map((t) => [t.name, t.hung.map((h) => h.kind)]))
    expect(byName).toEqual({ A: [1], B: [4, 2] })
  })
})
