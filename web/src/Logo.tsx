import { useEffect, useRef, useState } from 'react';
import { prefersStill } from './ui';

// The tick clock: a clock whose two hands, stopped at 10:08, make a tick. Drawn in a 64 box.
// The pivot sits low and left of the centre so the hands read as a tick.
const PIVOT = '28.5px 40px';
let played = false; // wind once per visit, not on every page change

/** The Hourfast mark. With `wind`, the hands spin fast, slow down and stop on the tick (about 4.5 s), once per visit and again on hover. */
export function Logo({ size = 24, wind = false, dark = false }: { size?: number; wind?: boolean; dark?: boolean }) {
  const [go, setGo] = useState(false);
  const ref = useRef<SVGSVGElement>(null);
  useEffect(() => {
    if (!wind || played || prefersStill()) return;
    played = true; setGo(true);
  }, [wind]);
  const replay = () => { if (!wind || prefersStill()) return; setGo(false); requestAnimationFrame(() => requestAnimationFrame(() => setGo(true))); };
  const face = dark ? 'var(--lime)' : 'var(--money)', hands = dark ? 'var(--money-deep)' : 'var(--lime)';
  return (
    <svg ref={ref} className={'logo' + (go ? ' wind' : '')} width={size} height={size} viewBox="0 0 64 64" aria-hidden="true"
      onMouseEnter={replay} onAnimationEnd={e => { if ((e.target as Element).classList.contains('m')) setGo(false); }}>
      <circle cx="32" cy="32" r="29" fill={face} />
      <path d="M32 7.5 V12 M56.5 32 H52 M32 56.5 V52 M7.5 32 H12" stroke={hands} strokeWidth="3" strokeLinecap="round" opacity=".55" />
      <g fill="none" stroke={hands} strokeWidth="6.5" strokeLinecap="round">
        <path className="h" d="M28.5 40 L19.5 30.5" style={{ transformOrigin: PIVOT }} />
        <path className="m" d="M28.5 40 L45.5 20.5" style={{ transformOrigin: PIVOT }} />
      </g>
      <circle cx="28.5" cy="40" r="2.3" fill={face} />
    </svg>
  );
}
