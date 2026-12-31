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
      {/* 5 golden apricot blossom petals */}
      {[0, 72, 144, 216, 288].map((deg) => (
        <g key={deg} transform={`rotate(${deg} 32 32)`}>
          <ellipse cx="32" cy="15" rx="10.5" ry="13.5" fill="#FACC15" />
          <ellipse cx="32" cy="17" rx="6.5" ry="8.5" fill="#FDE047" opacity="0.75" />
        </g>
      ))}
      {/* Warm orange-red stamen center */}
      <circle cx="32" cy="32" r="6.5" fill="#EA580C" />
      <circle cx="32" cy="32" r="3.2" fill="#FEF08A" />
      {[0, 45, 90, 135, 180, 225, 270, 315].map((deg) => (
        <circle
          key={deg}
          cx={32 + Math.cos((deg * Math.PI) / 180) * 9}
          cy={32 + Math.sin((deg * Math.PI) / 180) * 9}
          r="1.3"
          fill="#B45309"
        />
      ))}
    </svg>
  );
}

export function Tet2027Overlay() {
  const petals = useMemo(
    () =>
      Array.from({ length: 18 }).map((_, i) => ({
        id: i,
        left: `${(i * 5.7 + 2) % 98}%`,
        delay: `${(i * 0.7) % 9}s`,
        duration: `${9 + (i % 6) * 2.1}s`,
        size: 16 + (i % 4) * 5,
        isFullFlower: i % 3 === 0,
      })),
    [],
  );

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-30 overflow-hidden select-none"
    >
      {/* Top-Right Blooming Mai Branch */}
      <svg
        viewBox="0 0 360 220"
        className="absolute -right-2 -top-2 w-72 md:w-88 opacity-90 drop-shadow-sm"
        fill="none"
      >
        <path
          d="M360 12 C 295 36, 240 62, 165 86 C 122 100, 88 106, 52 128"
          stroke="#78350F"
          strokeWidth="6.5"
          strokeLinecap="round"
        />
        <path
          d="M275 44 C 245 85, 224 122, 192 155"
          stroke="#78350F"
          strokeWidth="4.5"
          strokeLinecap="round"
        />
        <path
          d="M196 76 C 165 44, 138 28, 108 18"
          stroke="#92400E"
          strokeWidth="3.5"
          strokeLinecap="round"
        />
        <path
          d="M238 98 C 275 112, 305 124, 336 146"
          stroke="#92400E"
          strokeWidth="3.2"
          strokeLinecap="round"
        />
        {/* Fresh green spring buds */}
        <ellipse cx="144" cy="64" rx="7" ry="3.5" transform="rotate(-30 144 64)" fill="#16A34A" />
        <ellipse cx="264" cy="74" rx="7" ry="3.5" transform="rotate(28 264 74)" fill="#15803D" />
        <ellipse cx="298" cy="118" rx="6" ry="3" transform="rotate(15 298 118)" fill="#16A34A" />
        {/* Clusters of golden 5-petal Mai blossoms */}
        {[
          { x: 315, y: 36, s: 0.95 },
          { x: 266, y: 42, s: 0.78 },
          { x: 222, y: 68, s: 1.05 },
          { x: 170, y: 84, s: 0.85 },
          { x: 112, y: 26, s: 0.72 },
          { x: 146, y: 44, s: 0.68 },
          { x: 66, y: 120, s: 0.82 },
          { x: 238, y: 108, s: 0.88 },
          { x: 196, y: 152, s: 0.76 },
          { x: 322, y: 140, s: 0.74 },
          { x: 288, y: 126, s: 0.64 },
        ].map((f, idx) => (
          <g key={idx} transform={`translate(${f.x - 32 * f.s}, ${f.y - 32 * f.s}) scale(${f.s})`}>
            {[0, 72, 144, 216, 288].map((deg) => (
              <ellipse
                key={deg}
                cx="32"
                cy="15"
                rx="10"
                ry="13"
                transform={`rotate(${deg} 32 32)`}
                fill="#FACC15"
              />
            ))}
            <circle cx="32" cy="32" r="6" fill="#DC2626" />
            <circle cx="32" cy="32" r="2.8" fill="#FEF08A" />
          </g>
        ))}
      </svg>

      {/* Bottom-Left Blooming Mai Accent */}
      <svg
        viewBox="0 0 240 160"
        className="absolute -left-2 -bottom-2 w-52 opacity-80"
        fill="none"
      >
        <path
          d="M0 150 C 55 128, 102 104, 168 62"
          stroke="#78350F"
          strokeWidth="5.5"
          strokeLinecap="round"
        />
        <path
          d="M68 120 C 102 126, 134 134, 172 146"
          stroke="#92400E"
          strokeWidth="3.2"
          strokeLinecap="round"
        />
        {[
          { x: 42, y: 132, s: 0.85 },
          { x: 96, y: 106, s: 0.92 },
          { x: 152, y: 68, s: 0.78 },
          { x: 138, y: 136, s: 0.72 },
        ].map((f, idx) => (
          <g key={idx} transform={`translate(${f.x - 32 * f.s}, ${f.y - 32 * f.s}) scale(${f.s})`}>
            {[0, 72, 144, 216, 288].map((deg) => (
              <ellipse
                key={deg}
                cx="32"
                cy="15"
                rx="10"
                ry="13"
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
            <MaiFlowerSvg size={p.size} className="opacity-85 drop-shadow-xs" />
          ) : (
            <svg width={p.size * 0.7} height={p.size * 0.7} viewBox="0 0 24 24" fill="none">
              <path
                d="M12 2 C 17 5, 20 11, 16 18 C 13 22, 9 22, 7 18 C 4 12, 7 5, 12 2 Z"
                fill="#FACC15"
                opacity="0.82"
              />
            </svg>
          )}
        </div>
      ))}
    </div>
  );
}
