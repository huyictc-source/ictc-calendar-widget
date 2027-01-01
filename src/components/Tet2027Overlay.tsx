import { useMemo } from 'react';

function MaiFlowerSvg({ size = 16, className = '' }: { size?: number; className?: string }) {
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
          <ellipse cx="32" cy="15" rx="10" ry="13" fill="#FACC15" />
          <ellipse cx="32" cy="17" rx="6" ry="8" fill="#FEF08A" opacity="0.8" />
        </g>
      ))}
      <circle cx="32" cy="32" r="5.5" fill="#DC2626" />
      <circle cx="32" cy="32" r="2.5" fill="#FEF08A" />
    </svg>
  );
}

export function Tet2027Overlay() {
  const petals = useMemo(
    () =>
      Array.from({ length: 12 }).map((_, i) => ({
        id: i,
        left: `${(i * 8.1 + 4) % 95}%`,
        delay: `${(i * 0.9) % 10}s`,
        duration: `${10 + (i % 5) * 2.2}s`,
        size: 12 + (i % 3) * 4,
        isFullFlower: i % 3 === 0,
      })),
    [],
  );

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-20 overflow-hidden select-none"
    >
      {/* Compact Top-Right Corner Mai Accent positioned below top header bar so it never touches "+ Thêm nhanh" */}
      <svg
        viewBox="0 0 220 120"
        className="absolute right-0 top-14 w-28 md:w-32 opacity-70"
        fill="none"
      >
        <path
          d="M220 4 C 185 16, 152 28, 108 42 C 86 48, 68 50, 50 58"
          stroke="#78350F"
          strokeWidth="4.5"
          strokeLinecap="round"
        />
        <path
          d="M174 20 C 160 44, 148 64, 132 82"
          stroke="#92400E"
          strokeWidth="3"
          strokeLinecap="round"
        />
        {/* Tiny Tet lantern tucked at far right edge */}
        <line x1="202" y1="12" x2="202" y2="30" stroke="#F59E0B" strokeWidth="1.8" />
        <ellipse cx="202" cy="40" rx="9" ry="11" fill="#DC2626" stroke="#FACC15" strokeWidth="1.5" />
        <line x1="202" y1="51" x2="202" y2="62" stroke="#DC2626" strokeWidth="1.8" />
        {/* Delicate Mai blossoms */}
        {[
          { x: 186, y: 18, s: 0.56 },
          { x: 148, y: 30, s: 0.5 },
          { x: 108, y: 42, s: 0.44 },
          { x: 64, y: 54, s: 0.36 },
          { x: 152, y: 58, s: 0.46 },
          { x: 132, y: 80, s: 0.38 },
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
            <circle cx="32" cy="32" r="5.5" fill="#DC2626" />
            <circle cx="32" cy="32" r="2.5" fill="#FEF08A" />
          </g>
        ))}
      </svg>

      {/* Compact Bottom-Right Corner Mai Accent (keeps Sidebar bottom 100% clear) */}
      <svg
        viewBox="0 0 180 100"
        className="absolute right-0 bottom-0 w-28 opacity-65"
        fill="none"
      >
        <path
          d="M180 96 C 148 80, 120 66, 84 44"
          stroke="#78350F"
          strokeWidth="4"
          strokeLinecap="round"
        />
        {[
          { x: 154, y: 82, s: 0.48 },
          { x: 122, y: 66, s: 0.44 },
          { x: 92, y: 48, s: 0.38 },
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
            <circle cx="32" cy="32" r="5.5" fill="#EA580C" />
            <circle cx="32" cy="32" r="2.5" fill="#FEF08A" />
          </g>
        ))}
      </svg>

      {/* Subtle Falling Golden Mai Petals */}
      {petals.map((p) => (
        <div
          key={p.id}
          style={{
            left: p.left,
            animationDelay: p.delay,
            animationDuration: p.duration,
          }}
          className="mai-fall absolute -top-8 opacity-55"
        >
          {p.isFullFlower ? (
            <MaiFlowerSvg size={p.size} />
          ) : (
            <svg width={p.size * 0.7} height={p.size * 0.7} viewBox="0 0 24 24" fill="none">
              <path
                d="M12 2 C 17 5, 20 11, 16 18 C 13 22, 9 22, 7 18 C 4 12, 7 5, 12 2 Z"
                fill="#FACC15"
                opacity="0.75"
              />
            </svg>
          )}
        </div>
      ))}
    </div>
  );
}
