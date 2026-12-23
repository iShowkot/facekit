import { useCallback, useEffect, useRef, useSyncExternalStore, type ReactNode } from 'react';
import { appearanceReady, onAppearance } from './engine/appearance';
import { render, type Face, type Stage, type View } from './engine/face';
import { useCase, type Mode } from './store';

/** A face drawn by the engine, sized by its parent (which must be positioned). */
export function Portrait({ face, stage = 'sketch', view, decorative }: { face: Face; stage?: Stage; view?: View; decorative?: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const latest = useRef({ face, stage, view });
  latest.current = { face, stage, view };
  const pending = useRef({ raf: 0, timer: 0 });
  const drawn = useRef(false);

  const draw = useCallback((quickFirst: boolean) => {
    const el = ref.current;
    if (!el) return;
    const w = el.clientWidth, h = el.clientHeight;
    if (w < 8 || h < 8) return;
    const { face, stage, view } = latest.current;
    const opts = { ...face, stage, view };
    cancelAnimationFrame(pending.current.raf);
    clearTimeout(pending.current.timer);
    const fine = () => render(el, opts, w * 2, h * 2);
    // Large portraits get a fast draft first so sliders stay responsive.
    if (!quickFirst || w * h < 60000) { fine(); return; }
    pending.current.raf = requestAnimationFrame(() => render(el, opts, w, h));
    pending.current.timer = window.setTimeout(fine, 220);
  }, []);

  const looks = useSyncExternalStore(onAppearance, appearanceReady);
  const key = JSON.stringify([face, stage, view, looks]);
  useEffect(() => { draw(drawn.current); drawn.current = true; }, [key, draw]);
  useEffect(() => {
    const el = ref.current, p = pending.current;
    if (!el) return;
    let first = true;
    const ro = new ResizeObserver(() => { if (first) first = false; else draw(false); });
    ro.observe(el);
    return () => { ro.disconnect(); cancelAnimationFrame(p.raf); clearTimeout(p.timer); };
  }, [draw]);

  return decorative ? <canvas ref={ref} className="portrait" aria-hidden="true" /> : <canvas ref={ref} className="portrait" role="img" aria-label="Composite face" />;
}

export function Seg<T extends string>({ label, options, value, onChange, block, disabled }: {
  label: string; options: readonly T[] | readonly (readonly [T, string])[]; value: T | undefined;
  onChange: (v: T) => void; block?: boolean; disabled?: (v: T) => boolean;
}) {
  const items = options.map((o) => (typeof o === 'string' ? [o, o] as const : o));
  return (
    <div role="group" aria-label={label} className={block ? 'seg block' : 'seg pn'} style={block ? { gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))` } : undefined}>
      {items.map(([id, name]) => (
        <button key={id} aria-pressed={value === id} disabled={disabled?.(id)} onClick={() => onChange(id)}>{name}</button>
      ))}
    </div>
  );
}

/**
 * Follow a finger or mouse across an element. The hidden range inputs stay for the keyboard and
 * screen readers, but touch browsers only move them when the invisible thumb itself is grabbed,
 * so pointing is handled here instead.
 */
export function drag(e: React.PointerEvent<HTMLElement>, move: (x: number, box: DOMRect, startX: number) => void) {
  const el = e.currentTarget, box = el.getBoundingClientRect(), startX = e.clientX;
  el.setPointerCapture(e.pointerId);
  move(e.clientX, box, startX);
  const onMove = (ev: PointerEvent) => move(ev.clientX, box, startX);
  const done = () => { el.removeEventListener('pointermove', onMove); el.removeEventListener('pointerup', done); el.removeEventListener('pointercancel', done); };
  el.addEventListener('pointermove', onMove); el.addEventListener('pointerup', done); el.addEventListener('pointercancel', done);
}

/** Slider whose bar carries its own label and value. Takes and gives 0 to 100. */
export function FillSlider({ label, value, onChange }: { label: string; value: number; onChange: (v: number) => void }) {
  const edge = 38 + value * .62;
  return (
    <label className="fs" onPointerDown={(e) => {
      // The track starts after the label, at 38% of the bar. A press on the label itself changes nothing.
      const b = e.currentTarget.getBoundingClientRect();
      if (e.clientX < b.left + b.width * .32) return;
      drag(e, (x, box) => onChange(Math.round(Math.max(0, Math.min(1, (x - box.left - box.width * .38) / (box.width * .62))) * 100)));
    }}>
      <span className="dots" aria-hidden="true" />
      <span className="bar" aria-hidden="true" style={{ width: `${edge}%` }} />
      <span className="knob" aria-hidden="true" style={{ left: `calc(${edge}% - 14px)` }} />
      <span className="lb">{label}</span>
      <span className="val" style={{ right: value > 72 ? `calc(${100 - edge}% + 24px)` : 16 }}>{value}</span>
      <input type="range" min={0} max={100} value={value} aria-label={label} onChange={(e) => onChange(Number(e.target.value))} />
    </label>
  );
}

export function Icon({ d, fill = 'none', size = 20, box = 24 }: { d: string; fill?: string; size?: number; box?: number }) {
  return (
    <svg width={size} height={size} viewBox={`0 0 ${box} ${box}`} fill="none" stroke="currentColor" strokeWidth={1.85} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={d} fill={fill} />
    </svg>
  );
}

export function ThemeButton() {
  const [s, dispatch] = useCase();
  return (
    <button className="pn round" aria-label={s.theme === 'light' ? 'Switch to dark' : 'Switch to light'} onClick={() => dispatch({ type: 'set', patch: { theme: s.theme === 'light' ? 'dark' : 'light' } })}>
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><circle cx="12" cy="12" r="8.5" /><path d="M12 3.5a8.5 8.5 0 010 17z" fill="currentColor" /></svg>
    </button>
  );
}

const MODES: [Mode, string][] = [['build', 'Build'], ['witness', 'Witness'], ['case', 'Case']];

export function Header({ lead, children }: { lead?: ReactNode; children?: ReactNode }) {
  const [s, dispatch] = useCase();
  return (
    <header className="top no-print">
      <div className="brand">
        {lead ?? <>
          <svg width="40" height="40" viewBox="0 0 40 40" aria-hidden="true"><rect width="40" height="40" rx="14" fill="#c2552f" /><path d="M20 9c6 0 9 4.200 9 10 0 7-4.500 12-9 12s-9-5-9-12c0-5.800 3-10 9-10z" fill="none" stroke="#fff" strokeWidth="2.200" /><path d="M20 9v22" stroke="#fff" strokeWidth="2.200" strokeDasharray="1 4" strokeLinecap="round" /></svg>
          <div className="who"><h1>{s.caseId ? `Case ${s.caseId}` : 'Untitled case'}</h1><span>{s.kind}{s.witness ? `, witness ${s.witness}` : ''}</span></div>
        </>}
      </div>
      <nav aria-label="Mode" className="modes pn">
        {MODES.map(([id, name]) => (
          <button key={id} aria-current={s.mode === id ? 'page' : undefined} onClick={() => dispatch({ type: 'set', patch: { mode: id } })}>{name}</button>
        ))}
      </nav>
      <div className="tools">{children}</div>
    </header>
  );
}
