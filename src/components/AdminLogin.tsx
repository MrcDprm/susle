'use client'

import { useRouter } from 'next/navigation'
import { useState, useTransition, type FormEvent } from 'react'
import { adminLoginAction, adminLogoutAction } from '@/app/actions'

const MESSAGES = {
  wrong: 'Anahtar doğru değil.',
  rate: 'Çok fazla deneme oldu. On beş dakika sonra yeniden dene.',
  generic: 'Bir şey ters gitti. Yeniden dene.',
}

export function AdminLogin() {
  const [key, setKey] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [pending, start] = useTransition()
  const router = useRouter()

  const submit = (e: FormEvent) => {
    e.preventDefault()
    setError(null)
    start(async () => {
      const r = await adminLoginAction(key)
      if (r.ok) {
        setKey('')
        router.refresh()
      } else setError(MESSAGES[r.error])
    })
  }

  return (
    <form className="admin-login" onSubmit={submit}>
      <h1>Süsle yönetim</h1>
      <label className="field">
        <span className="field-label">Yönetici anahtarı</span>
        <input type="password" value={key} onChange={(e) => setKey(e.target.value)} autoComplete="current-password" required />
      </label>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      <button className="btn" disabled={pending || key.length === 0}>
        {pending ? 'Kontrol ediliyor' : 'Giriş'}
      </button>
    </form>
  )
}

export function AdminLogout() {
  const router = useRouter()
  const [pending, start] = useTransition()
  return (
    <button
      type="button"
      className="btn-small"
      disabled={pending}
      onClick={() =>
        start(async () => {
          await adminLogoutAction()
          router.refresh()
        })
      }
    >
      Çıkış
    </button>
  )
}
