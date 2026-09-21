// Presentation belongs to the display slot, never to a case, star or day.
// Gradients retain the six original homepage color families for the detail dialog.
export const CASE_THEMES = [
  { name: 'purple', accent: '#BC8DE8', gradient: 'from-purple-900/70 to-indigo-900/70' },
  { name: 'amber', accent: '#E2AF7D', gradient: 'from-amber-900/70 to-yellow-900/70' },
  { name: 'teal', accent: '#74C9BE', gradient: 'from-teal-900/70 to-emerald-900/70' },
  { name: 'burgundy', accent: '#D67B96', gradient: 'from-rose-900/70 to-pink-900/70' },
  { name: 'blue', accent: '#7EAFE5', gradient: 'from-blue-900/70 to-sky-900/70' },
  { name: 'violet', accent: '#B68AE4', gradient: 'from-violet-900/70 to-purple-900/70' },
] as const

export type CaseTheme = typeof CASE_THEMES[number]
