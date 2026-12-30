/**
 * Uses the cropped Shivamogga District Police / Karnataka State emblem image
 * (`/ksp-crest.png` in `frontend/public/`).
 * - Standard mode: clean circular white-rimmed badge for the slim top header.
 * - Watermark mode: large faded circular seal matching the reference photo
 *   with curved English + Kannada text around the real emblem crest.
 */
export default function StatePoliceEmblem({ className = 'h-10 w-10', watermark = false }) {
  if (watermark) {
    return (
      <div className={`relative flex items-center justify-center ${className}`}>
        <svg
          viewBox="0 0 500 500"
          className="h-full w-full select-none"
          aria-hidden="true"
        >
          <defs>
            <path id="kspTopArc" d="M 86 250 A 164 164 0 1 1 414 250" fill="none" />
            <path id="kspBottomArc" d="M 74 250 A 176 176 0 0 0 426 250" fill="none" />
          </defs>

          {/* Outer warm brown ring seal (matches reference photo) */}
          <circle
            cx="250"
            cy="250"
            r="236"
            fill="#E8D8BE"
            fillOpacity="0.45"
            stroke="#8B6340"
            strokeWidth="5"
          />
          <circle
            cx="250"
            cy="250"
            r="224"
            fill="none"
            stroke="#A67C52"
            strokeWidth="2"
          />
          <circle
            cx="250"
            cy="250"
            r="142"
            fill="#F7EFE0"
            fillOpacity="0.65"
            stroke="#8B6340"
            strokeWidth="2.5"
          />

          {/* Curved top text */}
          <text
            fill="#6B4226"
            fontSize="31"
            fontWeight="700"
            letterSpacing="4.5"
          >
            <textPath href="#kspTopArc" startOffset="50%" textAnchor="middle">
              KARNATAKA STATE POLICE
            </textPath>
          </text>

          {/* Curved bottom Kannada text */}
          <text
            fill="#6B4226"
            fontSize="28"
            fontWeight="700"
            letterSpacing="2"
          >
            <textPath href="#kspBottomArc" startOffset="50%" textAnchor="middle">
              ಕರ್ನಾಟಕ ರಾಜ್ಯ ಪೊಲೀಸ್
            </textPath>
          </text>
        </svg>

        {/* Real cropped emblem centered inside the seal */}
        <img
          src="/ksp-crest.png"
          alt=""
          aria-hidden="true"
          className="absolute h-[46%] w-[46%] object-contain opacity-85 mix-blend-multiply"
        />
      </div>
    );
  }

  return (
    <div
      className={`flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-white p-0.5 shadow-sm ring-2 ring-bronze-light/70 ${className}`}
    >
      <img
        src="/ksp-crest.png"
        alt="Karnataka State Police Emblem"
        className="h-full w-full rounded-full object-contain"
      />
    </div>
  );
}
