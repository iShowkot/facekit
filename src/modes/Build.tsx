import { useMemo, useState } from 'react';
import type { Face, Look, Stage } from '../engine/face';
import { varyTex } from '../engine/appearance';
import { applyPreset, CONTROLS, meanShape, PRESETS, vary } from '../engine/shape';
import { CATEGORIES, type Category } from '../features';
import { faceOf, groupOf, useCase, type Reference, type Sure } from '../store';
import { drag, FillSlider, Header, Icon, Portrait, Seg, ThemeButton } from '../ui';

const THUMB_LOOK: Look = { cheek: .55, lid: .3, browDark: .68, bridge: .68, group: 'sa_m', tex: [], age: .15, hair: 0, beard: 0, mole: false, scar: false, glasses: false, seed: 4 };
const STAGES: readonly (readonly [Stage, string])[] = [['sketch', 'Sketch'], ['shaded', 'Tonal'], ['colour', 'Colour']];
const SURE: readonly Sure[] = ['Guessing', 'Fairly', 'Certain'];
const PER_PAGE = 9;
const REF_ICON = 'M4 5h16v14H4zM4 15l4.500-4.500 4 4 3-3L20 16M15.500 9.500h.01';

/** Shrink a chosen picture so it fits in the browser's storage, and read it as a data URL. */
function readImage(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const k = Math.min(1, 1100 / Math.max(img.width, img.height));
      const c = document.createElement('canvas');
      c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
      c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(img.src);
      resolve(c.toDataURL('image/jpeg', .85));
    };
    img.onerror = () => reject(new Error('That file is not a picture this browser can open.'));
    img.src = URL.createObjectURL(file);
  });
}

export function Build() {
  const [s, dispatch] = useCase();
  const [catName, setCat] = useState('Eyes');
  const [page, setPage] = useState(0);
  const [words, setWords] = useState<string[]>([]);
  const [refError, setRefError] = useState('');
  const refMode = catName === 'Reference';
  const cat = CATEGORIES.find((c) => c.name === catName) ?? CATEGORIES[1];
  const { look, adj } = s.sketch, years = Math.round(18 + look.age * 57), lower = cat.name.toLowerCase();
  const face = useMemo(() => faceOf(s.sketch), [s.sketch]);
  const open = (name: string) => { setCat(name); setPage(0); setWords([]); };

  // Presets for this category: measured shapes, or settings such as hair and beard.
  const base = useMemo(() => meanShape(groupOf(s)), [s.sex]);
  const all = useMemo(() => {
    if (cat.feature) {
      const f = cat.feature;
      return PRESETS[f].map((p, i) => ({ id: String(i), name: p.name, face: { ...THUMB_LOOK, group: groupOf(s), shape: applyPreset(base, f, p) } as Face,
        pick: () => dispatch({ type: 'put', shape: applyPreset(s.sketch.shape, f, p), what: `${cat.name} set to ${p.name}`, extra: { picked: { ...s.picked, [cat.name]: String(i) } } }) }));
    }
    return (cat.lookPresets ?? []).map(([name, v]) => ({ id: name, name, face: { ...THUMB_LOOK, group: groupOf(s), hair: cat.name === 'Hair' ? 0 : 1, ...v, shape: base } as Face,
      pick: () => dispatch({ type: 'put', look: v, what: `${cat.name} set to ${name.toLowerCase()}`, extra: { picked: { ...s.picked, [cat.name]: name } } }) }));
  }, [cat, base, s.sketch.shape, s.picked, dispatch]);
  const vocabulary = useMemo(() => (cat.feature ? [...new Set(PRESETS[cat.feature].flatMap((p) => p.name.split(', ').map((w) => w.replace(/^(very|slightly) /, ''))))].filter((w) => w !== 'average').sort() : []), [cat]);
  const shown = words.length ? all.filter((p) => words.every((w) => p.name.includes(w))) : all;
  const pages = Math.max(1, Math.ceil(shown.length / PER_PAGE)), at = Math.min(page, pages - 1);

  const setRef = (patch: Partial<Reference>) => s.ref && dispatch({ type: 'set', patch: { ref: { ...s.ref, ...patch } } });
  const loadRef = async (file?: File) => {
    if (!file) return;
    try { dispatch({ type: 'set', patch: { ref: { src: await readImage(file), show: true, opacity: .5, size: .5, rot: .5, x: .5, y: .5 } } }); setRefError(''); }
    catch (e) { setRefError(e instanceof Error ? e.message : 'Could not open that picture.'); }
  };
  const dockButton = (c: Category) => (
    <button key={c.name} className="f" aria-pressed={c.name === catName} onClick={() => open(c.name)}>
      <Icon d={c.icon} size={26} box={26} fill={c.name === catName ? 'var(--fill)' : 'none'} />{c.name}
    </button>
  );
  const ref = s.ref;
  // A long list of switches (marks) goes in the left panel as compact buttons, so nothing needs scrolling.
  const longList = (cat.toggles?.length ?? 0) > 4;
  const toggleButton = ([k, label]: [string, string], compact: boolean) => {
    // "glasses" and "flip" are plain settings; everything else is a named mark.
    const plain = k === 'glasses' || k === 'flip', list = look.marks ?? [];
    const on = plain ? Boolean(look[k as 'glasses' | 'flip']) : list.includes(k);
    const change: Partial<Look> = plain ? { [k]: !on } : { marks: on ? list.filter((m) => m !== k) : [...list, k] };
    return (
      <button key={k} className={compact ? 'pillsw' : 'switch'} role="switch" aria-checked={on} onClick={() => dispatch({ type: 'put', look: change, what: `${label} ${on ? 'removed' : 'added'}` })}>
        {compact ? label : <><span>{label}</span><span className="track" aria-hidden="true"><span /></span></>}
      </button>
    );
  };

  return <>
    <Header>
      <button className="pn round" aria-label="Reference picture" aria-pressed={refMode} onClick={() => open(refMode ? 'Eyes' : 'Reference')}><Icon d={REF_ICON} /></button>
      <div className="pn pair">
        <button aria-label="Undo" disabled={!s.past.length} onClick={() => dispatch({ type: 'undo' })}><Icon d="M9 14L4 9l5-5M4 9h10a6 6 0 010 12h-3" /></button>
        <button aria-label="Redo" disabled={!s.future.length} onClick={() => dispatch({ type: 'redo' })}><Icon d="M15 14l5-5-5-5M20 9H10a6 6 0 000 12h3" /></button>
      </div>
      <ThemeButton />
    </Header>

    <div className="cols">
      {refMode ? (
        <section className="pn presets side" aria-label="Reference picture">
          <div className="head"><h2>Reference</h2></div>
          <p className="hint">Put a CCTV frame or photo under the sketch and line the eyes up with the two marks. The picture stays in this browser.</p>
          <label className="cta file">{ref ? 'Choose another picture' : 'Choose a picture'}<input type="file" accept="image/*" onChange={(e) => { void loadRef(e.target.files?.[0]); e.target.value = ''; }} /></label>
          {refError && <p className="hint" role="alert">{refError}</p>}
          {ref && <button className="plain" onClick={() => dispatch({ type: 'set', patch: { ref: null } })}>Remove the picture</button>}
        </section>
      ) : (
        <section className={`pn presets side${longList ? ' list' : ''}`} aria-label={`${cat.name} presets`}>
          <div className="head"><h2>{cat.name}</h2>{longList ? <button className="clear" onClick={all[0]?.pick}>Clear all</button> : <span>{shown.length} {shown.length === 1 ? 'shape' : 'shapes'}</span>}</div>
          {longList && <div className="pills">{cat.toggles!.map((t) => toggleButton(t, true))}</div>}
          {vocabulary.length > 0 && (
            <div className="chips" role="group" aria-label="Narrow the list">
              {vocabulary.map((w) => (
                <button key={w} aria-pressed={words.includes(w)} onClick={() => { setWords(words.includes(w) ? words.filter((x) => x !== w) : [...words, w]); setPage(0); }}>{w}</button>
              ))}
            </div>
          )}
          <div className="grid">
            {shown.slice(at * PER_PAGE, at * PER_PAGE + PER_PAGE).map((p) => (
              <button key={p.id} className="preset" aria-pressed={s.picked[cat.name] === p.id} onClick={p.pick}>
                <span className="thumb" style={{ height: cat.thumb > 130 ? 118 : 104 }}><Portrait decorative face={p.face} view={cat.view} /></span>
                <span>{p.name}</span>
              </button>
            ))}
          </div>
          {shown.length === 0 && <p className="hint">No shape matches all of those words.</p>}
          {pages > 1 && (
            <div className="pager">
              <button aria-label="Previous shapes" disabled={at === 0} onClick={() => setPage(at - 1)}><Icon d="M15 5l-7 7 7 7" /></button>
              <span>{at + 1} of {pages}</span>
              <button aria-label="More shapes" disabled={at >= pages - 1} onClick={() => setPage(at + 1)}><Icon d="M9 5l7 7-7 7" /></button>
            </div>
          )}
        </section>
      )}

      <main className="stage">
        <Seg label="Render stage" options={STAGES} value={s.stage} onChange={(stage) => dispatch({ type: 'set', patch: { stage } })} />
        <div className="sheet">
          {ref?.show && (
            <div className="ref" aria-hidden="true">
              <img src={ref.src} alt="" style={{ opacity: ref.opacity, transform: `translate(${(ref.x - .5) * 100}%, ${(ref.y - .5) * 100}%) rotate(${(ref.rot - .5) * 60}deg) scale(${.4 + ref.size * 2.2})` }} />
            </div>
          )}
          <div className="in"><Portrait face={face} stage={s.stage} />{refMode && <span className="guides" aria-hidden="true"><i /><i /><i /></span>}</div>
          <span className="tl">Version {s.version}</span>
          <span className="tr">Composite, not a photo</span>
        </div>
        <nav aria-label="Features" className="pn dock">
          {CATEGORIES.slice(0, 4).map(dockButton)}
          <button className="cta" onClick={() => dispatch({ type: 'put', shape: vary(s.sketch.shape, .45), look: { tex: varyTex(look.tex ?? [], look.group ?? 'sa_m', .25) }, what: 'Tried a variation', extra: { picked: {}, version: s.version + 1 } })}>Vary</button>
          {CATEGORIES.slice(4).map(dockButton)}
        </nav>
      </main>

      <div className="side">
        <section className="pn age">
          <h2>Apparent age</h2>
          <div className="big">{years}</div>
          <label className="ruler" onPointerDown={(e) => {
            // The tape moves with the finger: one tick is one year.
            const from = years;
            drag(e, (x, _box, startX) => {
              const next = Math.max(18, Math.min(75, from - Math.round((x - startX) / 14)));
              dispatch({ type: 'put', look: { age: (next - 18) / 57 }, what: 'Age changed', key: 'age' });
            });
          }}>
            <span className="ticks" aria-hidden="true" style={{ backgroundPositionX: `calc(50% - ${((years - 18) * 14) % 14}px)` }} />
            <span className="needle" aria-hidden="true" />
            <input type="range" min={18} max={75} step={1} value={years} aria-label="Apparent age"
              onChange={(e) => dispatch({ type: 'put', look: { age: (Number(e.target.value) - 18) / 57 }, what: 'Age changed', key: 'age' })} />
          </label>
        </section>

        {refMode ? (
          <section className="pn adjust">
            <h2>Line up the picture</h2>
            {ref ? <>
              <FillSlider label="Strength" value={Math.round(ref.opacity * 100)} onChange={(v) => setRef({ opacity: v / 100 })} />
              <FillSlider label="Size" value={Math.round(ref.size * 100)} onChange={(v) => setRef({ size: v / 100 })} />
              <FillSlider label="Turn" value={Math.round(ref.rot * 100)} onChange={(v) => setRef({ rot: v / 100 })} />
              <FillSlider label="Left, right" value={Math.round(ref.x * 100)} onChange={(v) => setRef({ x: v / 100 })} />
              <FillSlider label="Up, down" value={Math.round((1 - ref.y) * 100)} onChange={(v) => setRef({ y: 1 - v / 100 })} />
              <button className="switch" role="switch" aria-checked={ref.show} onClick={() => setRef({ show: !ref.show })}><span>Show the picture</span><span className="track" aria-hidden="true"><span /></span></button>
            </> : <p className="hint">Choose a picture on the left first.</p>}
          </section>
        ) : (
          <section className="pn adjust">
            <h2>Adjust {lower}</h2>
            {cat.feature && CONTROLS[cat.feature].map(([k, label]) => (
              <FillSlider key={k} label={label} value={Math.round((adj[k] ?? .5) * 100)}
                onChange={(v) => dispatch({ type: 'put', adj: { [k]: v / 100 }, what: `${cat.name} adjusted`, key: `adj.${k}` })} />
            ))}
            {cat.lookSliders?.map(([k, label]) => (
              <FillSlider key={k} label={label} value={Math.round(((look[k] as number | undefined) ?? (k === 'grey' ? 0 : .5)) * 100)}
                onChange={(v) => dispatch({ type: 'put', look: { [k]: v / 100 }, what: `${cat.name} adjusted`, key: `look.${k}` })} />
            ))}
            {!longList && cat.toggles?.map((t) => toggleButton(t, false))}
            {!cat.feature && !cat.toggles && !cat.lookSliders && <p className="hint">Pick a preset on the left.</p>}
            <div className="sure">
              <h3>How sure is the witness of the {lower}?</h3>
              <Seg block label="Witness certainty" options={SURE} value={s.sure[cat.name]} onChange={(v) => dispatch({ type: 'set', patch: { sure: { ...s.sure, [cat.name]: v } } })} />
            </div>
          </section>
        )}
      </div>
    </div>
  </>;
}
