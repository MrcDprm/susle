import { createHmac } from 'node:crypto'
import { sameHash, sha256 } from './ids'

// Yönetici sayfası hesapsız çalışır: anahtarın kendisi hiçbir yerde saklanmaz, ortam değişkeninde
// yalnızca SHA-256 özeti durur. Özet tanımlı değilse sayfa hiç yokmuş gibi 404 döner.
const HASH_PATTERN = /^[0-9a-f]{64}$/

export function adminKeyHash(): string | null {
  const value = process.env.ADMIN_KEY_HASH?.trim().toLowerCase()
  return value && HASH_PATTERN.test(value) ? value : null
}

export function checkAdminKey(key: string, hash: string | null = adminKeyHash()): boolean {
  if (!hash || key.length < 24 || key.length > 200) return false
  return sameHash(sha256(key), hash)
}

// Çerezde anahtar değil, özetten türetilmiş bir imza durur. Anahtar değişince eski oturumlar kendiliğinden düşer.
export function adminToken(hash: string): string {
  return createHmac('sha256', hash).update('susle-yonetim-v1').digest('hex')
}

export function isAdminToken(value: string | undefined, hash: string | null = adminKeyHash()): boolean {
  if (!hash || !value || !HASH_PATTERN.test(value)) return false
  return sameHash(value, adminToken(hash))
}
