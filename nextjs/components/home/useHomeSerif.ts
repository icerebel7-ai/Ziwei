'use client'

import { useEffect, useState } from 'react'

// Keep the large Chinese font stylesheet out of the initial render path.
// Text uses the existing system-serif fallback until this shared chunk loads.
export function useHomeSerif() {
  const [className, setClassName] = useState('')

  useEffect(() => {
    let active = true
    import('./typography').then(({ homeSerif }) => {
      if (active) setClassName(homeSerif.variable)
    }).catch(() => {
      // A failed font request must not prevent reading or using the page.
    })
    return () => { active = false }
  }, [])

  return className
}
