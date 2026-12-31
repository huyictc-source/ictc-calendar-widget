import { useMemo } from 'react';

function MaiFlowerSvg({ size = 28, className = '' }: { size?: number; className?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      {[0, 72, 144, 216, 288].map((deg) => (
        <g key={deg} transform={`rotate(${deg} 32 32)`}>
          <ellipse cx="32" cy="14" rx="11" ry="14" fill="#FACC15" />
          <ellipse cx="32" cy="16" rx="7" ry="9" fill="#FEF08A" opacity="0.8" />
        </g>
      ))}
      <circle cx="32" cy="32" r="6.5" fill="#DC2626" />
      <circle cx="32" cy="32" r="3.2" fill="#FEF08A" />
      {[0, 45, 90, 135, 180, 225, 270, 315].map((deg) => (
        <circle
          key={deg}
          cx={32 + Math.cos((deg * Math.PI) / 180) * 9.5}
          cy={32 + Math.sin((deg * Math.PI) / 180) * 9.5}
          r="1.4"
          fill="#B45309"
        />
      ))}
    </svg>
  );
}

export function Tet2027Overlay() {
  const petals = useMemo(
    () =>
      Array.from({ length: 24 }).map((_, i) => ({
        id: i,
        left: `${(i * 4.2 + 1.5) % 97}%`,
        delay: `${(i * 0.55) % 8}s`,
        duration: `${8 + (i % 6) * 1.9}s`,
        size: 18 + (i % 4) * 6,
        isFullFlower: i % 2 === 0,
      })),
    [],
  );

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-40 overflow-hidden select-none"
    >
      {/* Top-Right Rich Blooming Mai Branch + Red Lantern */}
      <svg
        viewBox="0 0 420 260"
        className="absolute -right-2 -top-2 w-80 md:w-96 opacity-95 drop-shadow-md"
        fill="none"
      >
        {/* Main woody apricot branches */}
        <path
          d="M420 10 C 345 36, 275 66, 185 92 C 132 108, 86 116, 40 142"
          stroke="#78350F"
          strokeWidth="7.5"
          strokeLinecap="round"
        />
        <path
          d="M320 48 C 288 96, 260 140, 224 180"
          stroke="#78350F"
          strokeWidth="5"
          strokeLinecap="round"
        />
        <path
          d="M225 80 C 188 46, 156 26, 118 14"
          stroke="#92400E"
          strokeWidth="4"
          strokeLinecap="round"
        />
        <path
          d="M282 108 C 325 126, 360 142, 396 172"
          stroke="#92400E"
          strokeWidth="3.8"
          strokeLinecap="round"
        />

        {/* Hanging Red-Gold Tet Lantern */}
        <line x1="358" y1="36" x2="358" y2="74" stroke="#F59E0B" strokeWidth="2.5" />
        <rect x="348" y="72" width="20" height="5" rx="2" fill="#F59E0B" />
        <ellipse cx="358" cy="96" rx="18" ry="22" fill="#DC2626" stroke="#FACC15" strokeWidth="2" />
        <ellipse cx="358" cy="96" rx="9" ry="22" fill="none" stroke="#FACC15" strokeWidth="1.2" opacity="0.7" />
        <rect x="348" y="116" width="20" height="5" rx="2" fill="#F59E0B" />
        <line x1="358" y1="121" x2="358" y2="144" stroke="#DC2626" strokeWidth="2.5" />
        <circle cx="358" cy="126" r="3" fill="#FACC15" />

        {/* Fresh spring leaves */}
        <ellipse cx="164" cy="68" rx="8" ry="4" transform="rotate(-30 164 68)" fill="#16A34A" />
        <ellipse cx="294" cy="76" rx="8" ry="4" transform="rotate(28 294 76)" fill="#15803D" />
        <ellipse cx="122" cy="112" rx="7" ry="3.5" transform="rotate(-20 122 112)" fill="#16A34A" />

        {/* Dense Golden 5-Petal Mai Blossoms */}
        {[
          { x: 382, y: 28, s: 1.05 },
          { x: 322, y: 44, s: 0.92 },
          { x: 274, y: 62, s: 1.1 },
          { x: 215, y: 84, s: 0.95 },
          { x: 162, y: 98, s: 0.85 },
          { x: 118, y: 22, s: 0.82 },
          { x: 166, y: 44, s: 0.78 },
          { x: 78, y: 126, s: 0.92 },
          { x: 46, y: 144, s: 0.72 },
          { x: 282, y: 114, s: 0.96 },
          { x: 248, y: 150, s: 0.88 },
          { x: 220, y: 184, s: 0.8 },
          { x: 326, y: 138, s: 0.82 },
          { x: 386, y: 166, s: 0.86 },
        ].map((f, idx) => (
          <g key={idx} transform={`translate(${f.x - 32 * f.s}, ${f.y - 32 * f.s}) scale(${f.s})`}>
            {[0, 72, 144, 216, 288].map((deg) => (
              <ellipse
                key={deg}
                cx="32"
                cy="14"
                rx="10.5"
                ry="13.5"
                transform={`rotate(${deg} 32 32)`}
                fill="#FACC15"
              />
            ))}
            <circle cx="32" cy="32" r="6" fill="#DC2626" />
            <circle cx="32" cy="32" r="2.8" fill="#FEF08A" />
          </g>
        ))}
      </svg>

      {/* Bottom-Left Lush Mai Branch */}
      <svg
        viewBox="0 0 280 180"
        className="absolute -left-2 -bottom-2 w-60 opacity-90 drop-shadow-sm"
        fill="none"
      >
        <path
          d="M0 170 C 68 142, 126 112, 205 64"
          stroke="#78350F"
          strokeWidth="6.5"
          strokeLinecap="round"
        />
        <path
          d="M84 134 C 122 140, 160 150, 206 164"
          stroke="#92400E"
          strokeWidth="3.8"
          strokeLinecap="round"
        />
        {[
          { x: 46, y: 150, s: 0.96 },
          { x: 108, y: 122, s: 1.05 },
          { x: 164, y: 88, s: 0.9 },
          { x: 204, y: 64, s: 0.78 },
          { x: 148, y: 148, s: 0.85 },
          { x: 196, y: 160, s: 0.76 },
        ].map((f, idx) => (
          <g key={idx} transform={`translate(${f.x - 32 * f.s}, ${f.y - 32 * f.s}) scale(${f.s})`}>
            {[0, 72, 144, 216, 288].map((deg) => (
              <ellipse
                key={deg}
                cx="32"
                cy="14"
                rx="10.5"
                ry="13.5"
                transform={`rotate(${deg} 32 32)`}
                fill="#FACC15"
              />
            ))}
            <circle cx="32" cy="32" r="6" fill="#EA580C" />
            <circle cx="32" cy="32" r="2.8" fill="#FEF08A" />
          </g>
        ))}
      </svg>

      {/* Gently Falling Golden Mai Blossoms & Petals */}
      {petals.map((p) => (
        <div
          key={p.id}
          style={{
            left: p.left,
            animationDelay: p.delay,
            animationDuration: p.duration,
          }}
          className="mai-fall absolute -top-10"
        >
          {p.isFullFlower ? (
            <MaiFlowerSvg size={p.size} className="opacity-90 drop-shadow-xs" />
          ) : (
            <svg width={p.size * 0.72} height={p.size * 0.72} viewBox="0 0 24 24" fill="none">
              <path
                d="M12 2 C 17 5, 20 11, 16 18 C 13 22, 9 22, 7 18 C 4 12, 7 5, 12 2 Z"
                fill="#FACC15"
                opacity="0.88"
              />
            </svg>
          )}
        </div>
      ))}
    </div>
  );
}
