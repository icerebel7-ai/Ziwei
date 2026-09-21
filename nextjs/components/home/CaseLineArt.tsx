import type { ReactNode } from 'react'
import type { CaseTheme } from './case-themes'

// Static JSX paths preserve the six slot illustrations without image requests.
const scenes: Record<CaseTheme['name'], ReactNode> = {
  purple: <>
    <path d="M272 21a19 19 0 1 0 23 25 20 20 0 0 1-23-25Z"/><path d="m149 106 55-39 31 21 46-33 64 51m-116 0 45-28 28 14 40-26 51 40"/>
  </>,
  amber: <>
    <ellipse cx="304" cy="51" rx="33" ry="26"/><ellipse cx="304" cy="51" rx="13" ry="32" transform="rotate(35 304 51)"/><path d="M267 51h74m-37-34v68m-25 13h50m-38-15-7 15m33-15 7 15M164 105c21-14 40-14 60 0m114-7c19-12 42-12 67 0"/>
  </>,
  teal: <>
    <circle cx="303" cy="29" r="14"/><path d="m170 90 29-38 25 28 21-17 24 30m73-1 23-41 37 43M267 68c-44 18 87 12 43 30s-66 12-76 20m-26-13h23m95 2h30"/>
  </>,
  burgundy: <>
    <circle cx="276" cy="33" r="22"/><path d="m160 112 72-56 50 36 46-26 70 46m-175-6 31-18 22 10 20-11m48-25V42h24v22m-32-22 20-13 20 13m-20 0v20"/>
  </>,
  blue: <>
    <path d="m163 105 46-40 30 16 40-40 39 32 27-10 53 42m-111-51c-15 18 4 27-7 45m19-41c-15 18 4 27-7 45m-20 9h32m-38 7h43"/><path d="m331 19 3 8 8 3-8 3-3 8-3-8-8-3 8-3Z"/>
  </>,
  violet: <>
    <path d="M202 105V37m-21 39 21-24 21 24m-28-18 7-10 8 10m-34 35 26-25 26 25m44 11c27-10 64-10 49-22s-17-16-3-21m-14 0V45h24v16m-33-16 21-13 21 13M352 105V55m-17 25 17-23 17 23m-41 14 24-25 24 25"/>
  </>,
}

export default function CaseLineArt({ theme }: { theme: CaseTheme }) {
  return (
    <svg viewBox="0 0 440 120" preserveAspectRatio="xMaxYMid meet" fill="none" aria-hidden="true" focusable="false">
      <g stroke="currentColor" strokeWidth="1.1" strokeLinecap="round" strokeLinejoin="round" opacity=".65">
        {scenes[theme.name]}
      </g>
      <g fill="currentColor" opacity=".55">
        <circle cx="240" cy="23" r="1.2" />
        <circle cx="384" cy="35" r="1" />
        <circle cx="160" cy="48" r="1" />
      </g>
    </svg>
  )
}
