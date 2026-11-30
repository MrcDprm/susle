'use client'

import { useState } from 'react'
import { dict, type Lang } from '@/lib/i18n'
import { CopyField } from './CopyField'
import { Reminder, ShareTools } from './ShareTools'

// Ağaç açılınca gelen tanıtım, her ekranda tek iş: önce sevdiklerine gönder, sonra sahip linkini
// kaydet, en son hatırlatıcı. Gönderme adımı paylaşmadan geçilemez, ama altta küçük bir sonra
// paylaşırım bağlantısı vardır. Sahip linki kaydedilmeden pencere kapanmaz; linki kaybeden
// ağacını başka cihazdan yönetemez.
export function Welcome({ lang, treeId, treeName, shareUrl, ownerUrl, revealAt, onDone }: {
  lang: Lang
  treeId: string
  treeName: string
  shareUrl: string
  ownerUrl: string
  revealAt: string
  onDone: () => void
}) {
  const t = dict(lang)
  const w = t.welcome
  const [step, setStep] = useState(0)
  const [shared, setShared] = useState(false)
  const [saved, setSaved] = useState(false)

  return (
    <div className="welcome">
      <ol className="welcome-steps" aria-label={w.progress(step + 1, 3)}>
        {[0, 1, 2].map((i) => (
          <li key={i} className={i < step ? 'is-done' : i === step ? 'is-now' : ''} />
        ))}
      </ol>

      {step === 0 && (
        <section className="welcome-step" aria-live="polite">
          <h2 className="patch-title">{w.title}</h2>
          <p className="welcome-lead">{w.shareLead}</p>
          <ShareTools lang={lang} treeId={treeId} shareUrl={shareUrl} big track onShared={() => setShared(true)} />
          {shared && <p className="welcome-ok">{w.sharedNote}</p>}
          <div className="welcome-actions">
            <button type="button" className="btn welcome-done" disabled={!shared} onClick={() => setStep(1)}>
              {w.next}
            </button>
            {!shared && (
              <button type="button" className="btn-ghost" onClick={() => setStep(1)}>
                {w.later}
              </button>
            )}
          </div>
        </section>
      )}

      {step === 1 && (
        <section className="welcome-step" aria-live="polite">
          <h2 className="patch-title">{w.save}</h2>
          <p className="welcome-lead">{w.saveLead}</p>
          <div className="owner-key" onCopy={() => setSaved(true)}>
            <CopyField
              label={t.create.ownerLabel}
              hint={t.create.ownerHint}
              value={ownerUrl}
              copyLabel={t.owner.copyLink}
              copiedLabel={t.owner.copied}
              onCopied={() => setSaved(true)}
            />
          </div>
          <label className="check welcome-check">
            <input type="checkbox" checked={saved} onChange={(e) => setSaved(e.target.checked)} />
            <span>{w.confirm}</span>
          </label>
          <div className="welcome-actions">
            <button type="button" className="btn welcome-done" disabled={!saved} onClick={() => setStep(2)}>
              {w.next}
            </button>
          </div>
        </section>
      )}

      {step === 2 && (
        <section className="welcome-step" aria-live="polite">
          <h2 className="patch-title">{w.remind}</h2>
          <p className="welcome-lead">{w.remindLead}</p>
          <Reminder lang={lang} treeId={treeId} treeName={treeName} revealAt={revealAt} shareUrl={shareUrl} ownerUrl={ownerUrl} compact />
          <div className="welcome-actions">
            <button type="button" className="btn welcome-done" onClick={onDone}>
              {w.done}
            </button>
          </div>
        </section>
      )}
    </div>
  )
}
