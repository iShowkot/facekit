import { useState } from 'react';
import type { Stage } from '../engine/face';
import { CATEGORIES } from '../features';
import { exportNotice, exportPng, exportVariants } from '../export';
import { openCaseFile, saveCaseFile } from '../casefile';
import { adjusted } from '../engine/shape';
import { caseData, faceOf, useCase, type State } from '../store';
import { Header, Portrait, Seg, ThemeButton } from '../ui';

const STAGES: readonly (readonly [Stage, string])[] = [['sketch', 'Sketch'], ['shaded', 'Tonal'], ['colour', 'Colour']];
const SEXES: readonly (readonly ['male' | 'female', string])[] = [['male', 'Man'], ['female', 'Woman']];
const time = (t: number) => new Date(t).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

export function CaseRecord() {
  const [s, dispatch] = useCase();
  const [who, setWho] = useState<'Internal' | 'Public'>('Internal');
  const [format, setFormat] = useState<'PNG' | 'PDF'>('PNG');
  const [fileNote, setFileNote] = useState('');
  const face = faceOf(s.sketch);
  const pub = who === 'Public';
  // A public notice is always the sketch, so it cannot pass for a photograph.
  const stage = pub ? 'sketch' : s.stage;
  const set = (patch: Partial<State>) => dispatch({ type: 'set', patch });
  const confirm = () => s.confirmed ? set({ confirmed: false }) : dispatch({ type: 'note', what: 'Likeness confirmed', who: 'witness', extra: { confirmed: true } });
  const meta = { caseId: s.caseId, version: s.version, audience: who };
  const doExport = () => format === 'PDF' ? window.print() : pub ? exportNotice(face, s) : exportPng(face, stage, meta);
  const save = async () => {
    const password = window.prompt('Choose a password for this case file. It cannot be recovered if you forget it.');
    if (!password) return;
    try { await saveCaseFile(caseData(s), password, s.caseId); setFileNote('Case file saved.'); } catch { setFileNote('The case file could not be saved.'); }
  };
  // Two witnesses, one face: average this face with the one saved in another case file.
  const blend = async (file?: File) => {
    if (!file) return;
    const password = window.prompt('Password for the other witness’s case file');
    if (!password) return;
    try {
      const other = (await openCaseFile(file, password)).sketch;
      if (!other) throw new Error('No face in that file');
      const theirs = adjusted(other.shape, other.adj);
      dispatch({ type: 'put', shape: face.shape.map((v, i) => (v + theirs[i]) / 2), adj: {}, freshAdj: true, what: 'Blended with another witness’s face', extra: { version: s.version + 1, picked: {} } });
      setFileNote('Blended. The face is now halfway between the two.');
    } catch { setFileNote('Wrong password, or not a Facekit case file.'); }
  };
  const open = async (file?: File) => {
    if (!file) return;
    const password = window.prompt('Password for this case file');
    if (!password) return;
    try { dispatch({ type: 'load', state: await openCaseFile(file, password) }); setFileNote('Case file opened.'); } catch { setFileNote('Wrong password, or not a Facekit case file.'); }
  };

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
        <div className="in"><Portrait face={face} stage={stage} /></div>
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
          <div className="no-print"><Seg block label="Sex" options={SEXES} value={s.sex} onChange={(sex) => dispatch({ type: 'put', look: { group: sex === 'female' ? 'sa_f' : 'sa_m' }, what: `Recorded as a ${sex === 'female' ? 'woman' : 'man'}`, extra: { sex } })} /></div>
          <label className="desc">Description, in the witness’s words<textarea rows={4} value={s.description} onChange={(e) => set({ description: e.target.value })} /></label>
          <label className="desc no-print">Who to contact, for the public notice<textarea rows={2} value={s.contact} onChange={(e) => set({ contact: e.target.value })} /></label>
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
            {s.log.slice(0, 5).map((l) => (
              <li key={l.t}><span className="mini"><Portrait decorative face={faceOf(l.sketch)} /></span><span><b>{l.what}</b><small>{time(l.t)}, {l.who}</small></span></li>
            ))}
          </ol>
        </section>
        <section className="pn box">
          <h2>Export</h2>
          <Seg block label="Who it is for" options={['Internal', 'Public'] as const} value={who} onChange={setWho} />
          <Seg block label="File format" options={['PNG', 'PDF'] as const} value={format} onChange={setFormat} />
          <button className="cta" onClick={doExport}>{pub ? 'Export public notice' : format === 'PDF' ? 'Print case sheet' : 'Export image'}</button>
          <button className="plain" onClick={() => exportVariants(face, meta)}>Export a sheet of variants</button>
          <div className="files">
            <button className="plain" onClick={() => void save()}>Save case file</button>
            <label className="plain file">Open case file<input type="file" accept=".facekit,application/json" onChange={(e) => { void open(e.target.files?.[0]); e.target.value = ''; }} /></label>
          </div>
          <label className="plain file">Blend with another witness’s file<input type="file" accept=".facekit,application/json" onChange={(e) => { void blend(e.target.files?.[0]); e.target.value = ''; }} /></label>
          {fileNote && <p className="hint" role="status">{fileNote}</p>}
          <button className="plain danger" onClick={() => { if (window.confirm('Start a new case? This clears the current face, log and details from this browser.')) dispatch({ type: 'reset' }); }}>Start a new case</button>
        </section>
      </div>
    </div>
  </>;
}
