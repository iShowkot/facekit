import { useState } from 'react';
import { DEF, type Face, type Stage } from '../engine/face';
import { CATEGORIES } from '../features';
import { SHAPE_KEYS, useCase, type Sure } from '../store';
import { FillSlider, Header, Icon, Portrait, Seg, ThemeButton } from '../ui';

const THUMB_BASE: Face = { ...DEF, hair: 0, beard: 0, age: .15, seed: 4 };
const STAGES: readonly (readonly [Stage, string])[] = [['sketch', 'Sketch'], ['shaded', 'Tonal'], ['colour', 'Colour']];
const SURE: readonly Sure[] = ['Guessing', 'Fairly', 'Certain'];

export function Build() {
  const [s, dispatch] = useCase();
  const [catName, setCat] = useState('Eyes');
  const cat = CATEGORIES.find((c) => c.name === catName)!;
  const f = s.face, years = Math.round(18 + f.age * 57);
  const lower = cat.name.toLowerCase();

  const vary = () => {
    const patch: Partial<Face> = {};
    SHAPE_KEYS.forEach((k) => { patch[k] = Math.max(0, Math.min(1, f[k] + (Math.random() - .5) * .42)); });
    dispatch({ type: 'put', patch, what: 'Tried a variation', extra: { picked: {}, version: s.version + 1 } });
  };
  const dockButton = (c: typeof cat) => (
    <button key={c.name} className="f" aria-pressed={c.name === catName} onClick={() => setCat(c.name)}>
      <Icon d={c.icon} size={26} box={26} fill={c.name === catName ? 'var(--fill)' : 'none'} />{c.name}
    </button>
  );

  return <>
    <Header>
      <div className="pn pair">
        <button aria-label="Undo" disabled={!s.past.length} onClick={() => dispatch({ type: 'undo' })}><Icon d="M9 14L4 9l5-5M4 9h10a6 6 0 010 12h-3" /></button>
        <button aria-label="Redo" disabled={!s.future.length} onClick={() => dispatch({ type: 'redo' })}><Icon d="M15 14l5-5-5-5M20 9H10a6 6 0 000 12h3" /></button>
      </div>
      <ThemeButton />
    </Header>

    <div className="cols">
      <section className="pn presets side" aria-label={`${cat.name} presets`}>
        <div className="head"><h2>{cat.name}</h2><span>{cat.presets.length} presets</span></div>
        <div className="grid">
          {cat.presets.map(([name, v]) => (
            <button key={name} className="preset" aria-pressed={s.picked[cat.name] === name}
              onClick={() => dispatch({ type: 'put', patch: v, what: `${cat.name} set to ${name.toLowerCase()}`, extra: { picked: { ...s.picked, [cat.name]: name } } })}>
              <span className="thumb" style={{ height: cat.thumb }}><Portrait face={{ ...THUMB_BASE, ...cat.keep, ...v }} view={cat.view} /></span>
              <span>{name}</span>
            </button>
          ))}
        </div>
      </section>

      <main className="stage">
        <Seg label="Render stage" options={STAGES} value={s.stage} onChange={(stage) => dispatch({ type: 'set', patch: { stage } })} />
        <div className="sheet">
          <div className="in"><Portrait face={f} stage={s.stage} /></div>
          <span className="tl">Version {s.version}</span>
          <span className="tr">Composite, not a photo</span>
        </div>
        <nav aria-label="Features" className="pn dock">
          {CATEGORIES.slice(0, 4).map(dockButton)}
          <button className="cta" onClick={vary}>Vary</button>
          {CATEGORIES.slice(4).map(dockButton)}
        </nav>
      </main>

      <div className="side">
        <section className="pn age">
          <h2>Apparent age</h2>
          <div className="big">{years}</div>
          <label className="ruler">
            <span className="ticks" aria-hidden="true" style={{ backgroundPositionX: `calc(50% - ${((years - 18) * 14) % 14}px)` }} />
            <span className="needle" aria-hidden="true" />
            <input type="range" min={18} max={75} step={1} value={years} aria-label="Apparent age"
              onChange={(e) => dispatch({ type: 'put', patch: { age: (Number(e.target.value) - 18) / 57 }, what: 'Age changed', key: 'age' })} />
          </label>
        </section>

        <section className="pn adjust">
          <h2>Adjust {lower}</h2>
          {cat.sliders.map(([k, label]) => (
            <FillSlider key={k} label={label} value={Math.round((f[k] as number) * 100)} onChange={(v) => {
              const picked = { ...s.picked }; delete picked[cat.name];
              dispatch({ type: 'put', patch: { [k]: v / 100 }, what: `${cat.name} adjusted`, key: `${cat.name}.${k}`, extra: { picked } });
            }} />
          ))}
          {cat.toggles?.map(([k, label]) => (
            <button key={k} className="switch" role="switch" aria-checked={f[k]}
              onClick={() => dispatch({ type: 'put', patch: { [k]: !f[k] }, what: `${label} ${f[k] ? 'removed' : 'added'}` })}>
              <span>{label}</span><span className="track" aria-hidden="true"><span /></span>
            </button>
          ))}
          {!cat.sliders.length && !cat.toggles && <p className="hint">Pick a preset on the left.</p>}
          <div className="sure">
            <h3>How sure is the witness of the {lower}?</h3>
            <Seg block label="Witness certainty" options={SURE} value={s.sure[cat.name]} onChange={(v) => dispatch({ type: 'set', patch: { sure: { ...s.sure, [cat.name]: v } } })} />
          </div>
        </section>
      </div>
    </div>
  </>;
}
