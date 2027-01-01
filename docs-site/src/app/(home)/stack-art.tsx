// The hero art: the three layers an expo-pico app runs on, drawn as the stacked glass slabs of
// the NYC Tron UI mark. Each slab is labelled, so the picture is also the architecture.
const FACE =
  'M-141 -10 -19 -72 Q0 -82 19 -72 L141 -10 Q161 0 141 10 L19 72 Q0 82 -19 72 L-141 10 Q-161 0 -141 -10Z';
const SIDE = 'M-151 0V13Q-151 19 -141 23L-19 85Q0 95 19 85L141 23Q151 19 151 13V0Z';
// A "P" laid flat on the top face by the same isometric matrix the Tron mark uses for its "T".
const GLYPH =
  'M-34 -42H10Q40 -42 40 -14Q40 14 10 14H-8V42H-34ZM-8 -20V-8H8Q16 -8 16 -14Q16 -20 8 -20Z';

const layers = [
  { y: -84, label: 'Your Expo app', note: 'app.config.ts, React, Zustand', top: true },
  { y: 0, label: 'expo-pico', note: 'config plugin, Nitro Modules' },
  { y: 84, label: 'PICO SDK', note: 'Platform Service, Spatial SDK' },
];

export function StackArt() {
  return (
    <svg
      className="stack-art"
      viewBox="0 0 640 440"
      role="img"
      aria-labelledby="stack-art-title"
    >
      <title id="stack-art-title">
        An expo-pico app is three layers: your Expo app, the expo-pico packages, and the
        PICO SDK they call.
      </title>
      <defs>
        <linearGradient id="sa-glass" x2=".8" y2="1">
          <stop stopColor="#e9ffff" />
          <stop offset=".45" stopColor="#9ebeff" />
          <stop offset="1" stopColor="#4773ff" />
        </linearGradient>
        <linearGradient id="sa-side">
          <stop stopColor="#2445ea" />
          <stop offset=".45" stopColor="#82edff" />
          <stop offset=".5" stopColor="#d6faff" />
          <stop offset=".56" stopColor="#4076ff" />
          <stop offset="1" stopColor="#1026ad" />
        </linearGradient>
        <linearGradient id="sa-blue" x2=".85" y2=".9">
          <stop stopColor="#75eaff" />
          <stop offset=".5" stopColor="#436fff" />
          <stop offset="1" stopColor="#1727ce" />
        </linearGradient>
        <pattern id="sa-grid" width="64" height="32" patternUnits="userSpaceOnUse">
          <path d="M0 16 32 0 64 16 32 32Z" stroke="#7e9bfa" strokeOpacity=".38" fill="none" />
        </pattern>
        <radialGradient id="sa-fade">
          <stop offset=".4" stopColor="white" />
          <stop offset="1" stopColor="white" stopOpacity="0" />
        </radialGradient>
        <mask id="sa-mask">
          <rect width="640" height="440" fill="url(#sa-fade)" />
        </mask>
        <filter id="sa-blur" x="-50%" y="-80%" width="200%" height="280%">
          <feGaussianBlur stdDeviation="17" />
        </filter>
        <path id="sa-face" d={FACE} />
      </defs>
      <rect width="640" height="440" fill="url(#sa-grid)" mask="url(#sa-mask)" />
      <g transform="translate(220 215)">
        <ellipse cy="112" rx="130" ry="48" fill="#4164ff" opacity=".4" filter="url(#sa-blur)" />
        <path d="M-151 -84V96M151 -84V96M0 10V180" stroke="#6689ff" strokeDasharray="3 4" />
        {[...layers].reverse().map((l) => (
          <g key={l.label} transform={`translate(0 ${l.y})`}>
            <path d={SIDE} fill="url(#sa-side)" />
            <use
              href="#sa-face"
              fill={l.top ? 'url(#sa-blue)' : 'url(#sa-glass)'}
              stroke="#fff"
              strokeWidth="2"
            />
            {l.top ? (
              <>
                <use
                  href="#sa-face"
                  transform="scale(.92)"
                  fill="none"
                  stroke="#d1faff"
                  opacity=".6"
                />
                <path
                  transform="matrix(1 .51 -1 .51 0 0)"
                  d={GLYPH}
                  fill="white"
                  fillRule="evenodd"
                />
              </>
            ) : (
              <>
                <use href="#sa-face" fill="url(#sa-grid)" />
                <use
                  href="#sa-face"
                  transform="scale(.8)"
                  fill="#1c38ff"
                  filter="url(#sa-blur)"
                  opacity=".55"
                />
              </>
            )}
          </g>
        ))}
        {layers.map((l) => (
          <g key={`label-${l.label}`} className="stack-label">
            <path d={`M158 ${l.y + 6}H196`} stroke="#6689ff" strokeDasharray="3 4" />
            <circle cx="158" cy={l.y + 6} r="3" fill="#234de1" />
            <text x="206" y={l.y + 4}>
              {l.label}
            </text>
            <text x="206" y={l.y + 24} className="note">
              {l.note}
            </text>
          </g>
        ))}
      </g>
    </svg>
  );
}
