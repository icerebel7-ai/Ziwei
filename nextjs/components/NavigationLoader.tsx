'use client'

import { useEffect, useRef, useState } from 'react'
import { usePathname } from 'next/navigation'

export default function NavigationLoader() {
  const [visible, setVisible] = useState(false)
  const pathname = usePathname()
  const pendingRef = useRef(false)

  // Hide overlay once the new page's pathname is committed
  useEffect(() => {
    if (pendingRef.current) {
      setVisible(false)
      pendingRef.current = false
    }
  }, [pathname])

  useEffect(() => {
    const handleClick = (e: MouseEvent) => {
      const anchor = (e.target as Element).closest('a')
      if (!anchor) return

      const href = anchor.getAttribute('href')
      if (!href) return

      // Only intercept internal page navigations (not hash links, external, or same page)
      const isSameOriginPage =
        href.startsWith('/') &&
        !href.startsWith('/#') &&
        href.split('?')[0].split('#')[0] !== pathname

      if (isSameOriginPage && !anchor.hasAttribute('target')) {
        setVisible(true)
        pendingRef.current = true
      }
    }

    document.addEventListener('click', handleClick)
    return () => document.removeEventListener('click', handleClick)
  }, [pathname])

  if (!visible) return null

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm">
      <div className="relative w-14 h-14">
        <div className="absolute inset-0 rounded-full bg-primary-500/20 blur-md animate-pulse" />
        <svg className="relative animate-spin w-14 h-14 drop-shadow-[0_0_8px_rgba(168,85,247,0.8)]" viewBox="0 0 50 50" fill="none">
          <circle cx="25" cy="25" r="20" stroke="rgba(168,85,247,0.15)" strokeWidth="5" />
          <circle cx="25" cy="25" r="20" stroke="rgba(168,85,247,1)" strokeWidth="5"
            strokeLinecap="round" strokeDasharray="42 84" />
        </svg>
      </div>
    </div>
  )
}
