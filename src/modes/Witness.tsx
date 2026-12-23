import { CATEGORIES } from '../features';
import { breed, candidateFace, freshPool, groupOf, useCase } from '../store';
import { drag, Header, Portrait } from '../ui';

const TEXT = {
  en: { other: 'বাংলা', round: 'Round', title: 'Which faces are closest to the person you saw?', help: 'Pick up to three. Small details can wait, they come next.', closeQ: 'How close is the best one?', low: 'Not close', high: 'Very close', saidTitle: 'What you told us', nothing: 'Nothing written down yet.', unsureTitle: 'You weren’t sure about', none: 'None of these', pick: 'Pick a face first', next: 'Show closer faces', refine: 'Work on this one', face: 'Face' },
  bn: { other: 'English', round: 'ধাপ', title: 'যাকে দেখেছেন, কোন মুখগুলো তার সবচেয়ে কাছাকাছি?', help: 'সর্বোচ্চ তিনটি বেছে নিন। খুঁটিনাটি পরে ঠিক করা যাবে।', closeQ: 'সবচেয়ে কাছেরটি কতটা মেলে?', low: 'মেলে না', high: 'খুব মেলে', saidTitle: 'আপনি যা বলেছেন', nothing: 'এখনও কিছু লেখা হয়নি।', unsureTitle: 'যা নিয়ে নিশ্চিত নন', none: 'কোনোটিই নয়', pick: 'আগে একটি মুখ বাছুন', next: 'আরও কাছাকাছি মুখ দেখান', refine: 'এই মুখটি নিয়ে কাজ করুন', face: 'মুখ' },
};
const BN_FEATURES: Record<string, string> = { Face: 'মুখের গড়ন', Eyes: 'চোখ', Brows: 'ভ্রু', Nose: 'নাক', Lips: 'ঠোঁট', Hair: 'চুল', Beard: 'দাড়ি', Marks: 'দাগ' };

export function Witness() {
  const [s, dispatch] = useCase();
  const t = TEXT[s.lang], n = s.chosen.length;
  const num = (v: number | string) => (s.lang === 'bn' ? String(v).replace(/\d/g, (d) => '০১২৩৪৫৬৭৮৯'[Number(d)]) : String(v));
  const unsure = CATEGORIES.filter((c) => s.sure[c.name] === 'Guessing').map((c) => (s.lang === 'bn' ? BN_FEATURES[c.name] : c.name.toLowerCase()));

  // Witness rounds only vary the shape of the face. Hair, beard and marks stay as set in Build.
  const look = s.sketch.look;
  const toggle = (i: number) => dispatch({ type: 'set', patch: { chosen: s.chosen.includes(i) ? s.chosen.filter((q) => q !== i) : n < 3 ? [...s.chosen, i] : s.chosen } });
  // The closer the witness says the best face is, the less the next round strays.
  const next = () => dispatch({ type: 'set', patch: { pool: breed(s.chosen.map((i) => s.pool[i]), groupOf(s), .9 - s.close * .07), chosen: [], round: s.round + 1 } });
  const refine = () => dispatch({ type: 'put', shape: candidateFace(s.pool[s.chosen[0]], look).shape, adj: {}, freshAdj: true, look: { seed: s.pool[s.chosen[0]].seed, tex: s.pool[s.chosen[0]].tex ?? [] }, what: `Started from a round ${s.round} pick`, who: 'witness', extra: { mode: 'build', picked: {}, version: s.version + 1 } });

  return <>
    <Header lead={<div className="rounds">
      <span>{t.round} {num(s.round)}</span>
      <span className="dots" aria-hidden="true">
        {Array.from({ length: Math.max(6, s.round) }, (_, i) => <i key={i} className={i + 1 === s.round ? 'now' : i + 1 < s.round ? 'done' : ''} />)}
      </span>
    </div>}>
      <button className="pn pill" lang={s.lang === 'en' ? 'bn' : 'en'} onClick={() => dispatch({ type: 'set', patch: { lang: s.lang === 'en' ? 'bn' : 'en' } })}>{t.other}</button>
    </Header>

    <div className="cols witness" lang={s.lang}>
      <main>
        <div className="ask"><h1>{t.title}</h1><p>{t.help}</p></div>
        <div className="faces">
          {s.pool.map((candidate, i) => {
            const at = s.chosen.indexOf(i);
            return (
              <button key={`${s.round}-${i}`} className="face" aria-pressed={at >= 0} aria-label={`${t.face} ${num(i + 1)}`} onClick={() => toggle(i)}>
                <span className="in"><Portrait decorative face={candidateFace(candidate, look)} /></span>
                {at >= 0 && <span className="badge">{num(at + 1)}</span>}
              </button>
            );
          })}
        </div>
      </main>

      <aside className="pn">
        <div className="close">
          <h2>{t.closeQ}</h2>
          <div className="big">{s.lang === 'bn' ? `১০-এ ${num(s.close)}` : `${s.close} of 10`}</div>
          <label className="scale" onPointerDown={(e) => drag(e, (x, box) => dispatch({ type: 'set', patch: { close: Math.round(Math.max(0, Math.min(1, (x - box.left - 8) / (box.width - 16))) * 10) } }))}>
            <span className="ticks" aria-hidden="true">
              {Array.from({ length: 21 }, (_, i) => <i key={i} className={i === s.close * 2 ? 'now' : i % 2 ? 'half' : ''} style={{ opacity: i === s.close * 2 ? 1 : i < s.close * 2 ? .95 : .45 }} />)}
            </span>
            <input type="range" min={0} max={10} step={1} value={s.close} aria-label={t.closeQ} onChange={(e) => dispatch({ type: 'set', patch: { close: Number(e.target.value) } })} />
          </label>
          <div className="ends"><span>{t.low}</span><span>{t.high}</span></div>
        </div>
        <div className="card"><h2>{t.saidTitle}</h2><p>{s.description || t.nothing}</p></div>
        {unsure.length > 0 && <div className="card"><h2>{t.unsureTitle}</h2><p>{unsure.join(', ')}</p></div>}
        <div className="acts">
          <button className="cta" disabled={!n} onClick={next}>{n ? t.next : t.pick}</button>
          {n === 1 && <button className="plain" onClick={refine}>{t.refine}</button>}
          <button className="plain" onClick={() => dispatch({ type: 'set', patch: { pool: freshPool(groupOf(s)), chosen: [] } })}>{t.none}</button>
        </div>
      </aside>
    </div>
  </>;
}
