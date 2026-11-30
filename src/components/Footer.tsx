'use client'

import { useEffect, useState } from 'react'

export function Footer() {
  const [year, setYear] = useState<number | null>(null)
  useEffect(() => setYear(new Date().getFullYear()), [])
  return (
    <footer className="footer">
      © {year ?? ''}{' '}
      <a href="https://www.miracdeprem.com" target="_blank" rel="noopener">
        Miraç Deprem
      </a>
    </footer>
  )
}
