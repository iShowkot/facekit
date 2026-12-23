import { useState } from 'react';
import type { Stage } from '../engine/face';
import { CATEGORIES } from '../features';
import { exportPng } from '../export';
import { useCase, type State } from '../store';
import { Header, Portrait, Seg, ThemeButton } from '../ui';

const STAGES: readonly (readonly [Stage, string])[] = [['sketch', 'Sketch'], ['shaded', 'Tonal'], ['colour', 'Colour']];
const time = (t: number) => new Date(t).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

export function CaseRecord() {
  const [s, dispatch] = useCase();
  const [who, setWho] = useState<'Internal' | 'Public'>('Internal');
  const [format, setFormat] = useState<'PNG' | 'PDF'>('PNG');
  const pub = who === 'Public';
  // A public notice is always the sketch, so it cannot pass for a photograph.
  const stage = pub ? 'sketch' : s.stage;
  const set = (patch: Partial<State>) => dispatch({ type: 'set', patch });
  const confirm = () => s.confirmed ? set({ confirmed: false }) : dispatch({ type: 'note', what: 'Likeness confirmed', who: 'witness', extra: { confirmed: true } });
  const doExport = () => format === 'PDF' ? window.print() : exportPng(s.face, stage, { caseId: s.caseId, version: s.version, audience: who });

  return <>
    <Header>
      <button className="pn pill" aria-pressed={s.confirmed} onClick={confirm}>{s.confirmed ? `Confirmed${s.witness ? ` by ${s.witness}` : ''}` : 'Mark as confirmed'}</button>
      <ThemeButton />
    </Header>

    <div className="cols record">
      <main className="paper">
        <div className="bar">
          <span className="no-print"><Seg block label="Render stage" options={STAGES} value={stage} disabled={(id) => pub && id !== 'sketch'} onChange={(v) => set({ stage: v })} /></span>
          <strong>Composite, not a photo</strong>
        </div>
        <div className="in"><Portrait face={s.face} stage={stage} /></div>
        <p>{s.caseId ? `Case ${s.caseId}, version` : 'Version'} {s.version}. {pub ? 'Public notices always use the sketch, so nobody mistakes it for a photograph.' : 'For use inside the unit only.'}</p>
      </main>

      <div className="side wide">
        <section className="pn box">
          <h2>Case details</h2>
          <div className="fields no-print">
            <label>Case number<input value={s.caseId} onChange={(e) => set({ caseId: e.target.value })} /></label>
            <label>Witness<input value={s.witness} onChange={(e) => set({ witness: e.target.value })} /></label>
          </div>
          <div className="no-print"><Seg block label="Case type" options={['Missing person', 'Suspect'] as const} value={s.kind as 'Missing person' | 'Suspect'} onChange={(kind) => set({ kind })} /></div>
          <label className="desc">Description, in the witness’s words<textarea rows={4} value={s.description} onChange={(e) => set({ description: e.target.value })} /></label>
        </section>
        <section className="pn box grow">
          <h2>How sure the witness was</h2>
          <div className="conf">
            {CATEGORIES.map((c) => {
              const v = s.sure[c.name];
              return <div key={c.name} className={`row ${v ?? 'unset'}`}><span className="fillbar" aria-hidden="true" /><span>{c.name}</span><b>{v ?? 'Not recorded'}</b></div>;
            })}
          </div>
        </section>
      </div>

      <div className="side no-print">
        <section className="pn box grow">
          <h2>Change log</h2>
          {s.log.length === 0 && <p className="hint">Changes to the face will be listed here.</p>}
          <ol className="log">
            {s.log.slice(0, 7).map((l) => (
              <li key={l.t}><span className="mini"><Portrait face={l.face} /></span><span><b>{l.what}</b><small>{time(l.t)}, {l.who}</small></span></li>
            ))}
          </ol>
        </section>
        <section className="pn box">
          <h2>Export</h2>
          <Seg block label="Who it is for" options={['Internal', 'Public'] as const} value={who} onChange={setWho} />
          <Seg block label="File format" options={['PNG', 'PDF'] as const} value={format} onChange={setFormat} />
          <button className="cta" onClick={doExport}>{pub ? 'Export public notice' : format === 'PDF' ? 'Print case sheet' : 'Export image'}</button>
          <button className="plain danger" onClick={() => { if (window.confirm('Start a new case? This clears the current face, log and details from this browser.')) dispatch({ type: 'reset' }); }}>Start a new case</button>
        </section>
      </div>
    </div>
  </>;
}
