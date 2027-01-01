import type { ComponentChildren } from 'preact';

function Svg({ size = 22, width = 1.7, children }: { size?: number; width?: number; children: ComponentChildren }) {
  return (
    <svg
      aria-hidden="true"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width={width}
      stroke-linecap="round"
      stroke-linejoin="round"
    >
      {children}
    </svg>
  );
}

export type IconName = 'home' | 'spells' | 'duels' | 'tavern' | 'workshop' | 'power' | 'w' | 'wo' | 'h' | 'sparks';

const PATHS: Record<IconName, string[]> = {
  home: ['M4 11l8-7 8 7v9H4z', 'M10 20v-6h4v6'],
  spells: ['M4 20 15 9', 'M17 3v4M15 5h4M20 11v2M19 12h2M9 4v2M8 5h2'],
  duels: ['M5 4l14 16M19 4 5 20', 'M3 8l5-5M16 21l5-5M21 8l-5-5M8 21l-5-5'],
  tavern: ['M10 3h4M11 3v5l-5 9a3 3 0 0 0 2.6 4.5h6.8A3 3 0 0 0 18 17l-5-9V3', 'M8 15h8'],
  workshop: ['M6 3h12l3 6-9 12L3 9z', 'M3 9h18M9 3l3 18M15 3l-3 18'],
  power: ['M13 2 4 14h7l-1 8 9-12h-7z'],
  w: ['M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2z', 'M4 21a2 2 0 0 0 2 2h13v-4M8 8h7'],
  wo: ['M12 3c1 4 5 5 5 10a5 5 0 0 1-10 0c0-2 1-3 2-4 0 2 1 3 2 3 0-3-1-5 1-9z'],
  h: ['M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z'],
  sparks: ['M12 3l2.2 6.8L21 12l-6.8 2.2L12 21l-2.2-6.8L3 12l6.8-2.2z'],
};

export function Icon({ name, size }: { name: IconName; size?: number }) {
  return (
    <Svg size={size}>
      {PATHS[name].map((d) => (
        <path d={d} />
      ))}
    </Svg>
  );
}
