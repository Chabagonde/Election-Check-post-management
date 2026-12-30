import StatePoliceEmblem from '../components/common/StatePoliceEmblem';

export default function AuthLayout({ children }) {
  return (
    <div
      className="relative flex min-h-screen flex-col overflow-hidden"
      style={{
        background:
          'radial-gradient(circle at 50% 48%, #F5EFE6 0%, #EFE6D8 58%, #E4D4BE 100%)',
      }}
    >
      {/* Slim Dark Brown Top Header Bar */}
      <header className="relative z-20 flex h-14 shrink-0 items-center justify-between border-b border-[#D7C9BA]/40 bg-[#4E342E] px-4 shadow-md sm:px-6">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-sm border border-[#D7C9BA] bg-white p-0.5">
            <img
              src="/ksp-crest.png"
              alt="Karnataka State Police Emblem"
              className="h-full w-full object-contain"
            />
          </div>
          <div className="leading-tight">
            <h1 className="text-sm font-bold tracking-wide text-white sm:text-[15px]">
              Check Post Management
            </h1>
            <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[#E6D5C3]">
              SHIVAMOGGA DISTRICT POLICE
            </p>
          </div>
        </div>
      </header>

      {/* Main Canvas with Reference-Style Curved Waves & Centered Emblem Seal */}
      <main className="relative flex flex-1 items-center overflow-hidden">
        {/* Top-right sweeping warm brown/bronze wave ribbon (matches reference photo) */}
        <svg
          viewBox="0 0 1440 220"
          preserveAspectRatio="none"
          className="pointer-events-none absolute right-0 top-0 z-0 h-28 w-full sm:h-36"
          aria-hidden="true"
        >
          <path
            d="M 760 0 L 1440 0 L 1440 165 Q 1180 120 980 55 Q 860 15 760 0 Z"
            fill="#8B6340"
            fillOpacity="0.22"
          />
          <path
            d="M 920 0 L 1440 0 L 1440 112 Q 1240 85 1080 35 Q 1000 10 920 0 Z"
            fill="#5C3820"
            fillOpacity="0.28"
          />
        </svg>

        {/* Bottom sweeping warm brown/bronze wave ribbon (matches reference photo) */}
        <svg
          viewBox="0 0 1440 160"
          preserveAspectRatio="none"
          className="pointer-events-none absolute bottom-0 left-0 z-0 h-20 w-full sm:h-28"
          aria-hidden="true"
        >
          <path
            d="M 0 120 Q 280 55 640 105 Q 1040 155 1440 35 L 1440 160 L 0 160 Z"
            fill="#8B6340"
            fillOpacity="0.22"
          />
          <path
            d="M 0 142 Q 360 95 760 132 Q 1140 168 1440 72 L 1440 160 L 0 160 Z"
            fill="#3B2314"
            fillOpacity="0.32"
          />
        </svg>

        {/* Centered Large Faded Karnataka State Police Emblem Watermark */}
        <div className="pointer-events-none absolute inset-0 z-0 flex items-center justify-center">
          <StatePoliceEmblem
            watermark
            className="h-[340px] w-[340px] opacity-[0.26] sm:h-[440px] sm:w-[440px] lg:h-[510px] lg:w-[510px]"
          />
        </div>

        {/* Foreground Content */}
        <div className="relative z-10 w-full px-4 py-8 sm:px-8 lg:px-14">
          {children}
        </div>
      </main>

      {/* Slim Dark Brown Footer Bar */}
      <footer className="relative z-20 flex h-11 shrink-0 items-center justify-between border-t border-[#D7C9BA]/30 bg-[#4E342E] px-4 sm:px-6">
        <div className="leading-tight">
          <p className="text-xs font-semibold tracking-wide text-white">
            Shivamogga District Police
          </p>
          <p className="hidden text-[10px] text-[#E6D5C3]/90 sm:block">
            Safe District, Secure Community
          </p>
        </div>
        <div className="flex items-center gap-4 text-[10px] font-medium text-[#E6D5C3]">
          <span>Privacy</span>
          <span>Terms</span>
        </div>
      </footer>
    </div>
  );
}
