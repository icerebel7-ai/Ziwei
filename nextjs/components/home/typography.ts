import { Noto_Serif_SC } from 'next/font/google'

// Scoped to the redesigned homepage sections. Chinese subsets load as needed.
export const homeSerif = Noto_Serif_SC({
  weight: ['400', '600'],
  display: 'swap',
  preload: false,
  variable: '--font-home-serif',
})
