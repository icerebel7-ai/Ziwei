export default function PageLoading() {
  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/50 backdrop-blur-sm">
      <div className="relative w-14 h-14">
        {/* Glow backdrop */}
        <div className="absolute inset-0 rounded-full bg-primary-500/20 blur-md animate-pulse" />
        {/* SVG spinner — round linecap gives smooth arc edges */}
        <svg className="relative animate-spin w-14 h-14 drop-shadow-[0_0_8px_rgba(168,85,247,0.8)]" viewBox="0 0 50 50" fill="none">
          <circle cx="25" cy="25" r="20" stroke="rgba(168,85,247,0.15)" strokeWidth="5" />
          <circle cx="25" cy="25" r="20" stroke="rgba(168,85,247,1)" strokeWidth="5"
            strokeLinecap="round" strokeDasharray="42 84" />
        </svg>
      </div>
    </div>
  )
}
