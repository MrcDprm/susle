import { afterEach, describe, expect, it, vi } from 'vitest'
import { readStored, writeStored } from '@/lib/storage'

afterEach(() => vi.unstubAllGlobals())

describe('readStored ve writeStored', () => {
  it('depolama açıkken yazılan değeri okur', () => {
    const data = new Map<string, string>()
    vi.stubGlobal('localStorage', { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => data.set(k, v) })
    writeStored('a', '1')
    expect(readStored('a')).toBe('1')
    expect(readStored('b')).toBeNull()
  })

  it('depolama kapalıyken hata fırlatmaz', () => {
    const blocked = () => {
      throw new Error('SecurityError')
    }
    vi.stubGlobal('localStorage', { getItem: blocked, setItem: blocked })
    expect(readStored('a')).toBeNull()
    expect(() => writeStored('a', '1')).not.toThrow()
  })
})
