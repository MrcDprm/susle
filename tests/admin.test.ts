import { beforeEach, describe, expect, it } from 'vitest'
import { adminToken, checkAdminKey, isAdminToken } from '@/lib/admin'
import type { Db } from '@/lib/db/client'
import { openLocalDb } from '@/lib/db/local'
import { sha256 } from '@/lib/ids'
import { siteStats } from '@/lib/stats'
import { createTree, hangOrnament, updateLook } from '@/lib/trees'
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

  it('mesaj metinleri, yazan adları ve sahip anahtarı hiçbir alanda yer almaz', async () => {
    const t = await createTree(db, { name: 'Kilit', style: 0, lang: 'tr' }, new Date('2026-12-05T08:00:00Z'))
    await hangOrnament(db, { treeId: t.id, kind: 0, ipHash: 'ozet', authorName: 'Gizli Yazar', body: 'GIZLI-METIN', isPublic: false }, new Date('2026-12-05T09:00:00Z'))
    const text = JSON.stringify(await siteStats(db, new Date('2026-12-10T12:00:00Z')))
    expect(text).not.toContain('GIZLI-METIN')
    expect(text).not.toContain('Gizli Yazar')
    expect(text).not.toContain('ozet')
    expect(text).not.toMatch(/owner|hash/i)
  })
})
