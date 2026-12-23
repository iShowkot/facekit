import { render, type Face, type Stage } from './engine/face';
import type { State } from './store';

const FONT = '"Figtree Variable", "Noto Sans Bengali Variable", system-ui, sans-serif';
const PAPER = '#fdfcfa';
interface Meta { caseId: string; version: number; audience: string }

function draw(face: Face, stage: Stage, w: number, h: number) {
  const c = document.createElement('canvas');
  render(c, { ...face, stage }, w, h);
  return c;
}
function save(canvas: HTMLCanvasElement, name: string) {
  canvas.toBlob((blob) => {
    if (!blob) return;
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }, 'image/png');
}
const fileName = (m: Meta, kind: string) => `facekit-${(m.caseId || 'case').replace(/[^\w-]+/g, '-')}-v${m.version}-${kind}.png`;
const footer = (m: Meta) => [m.caseId && `Case ${m.caseId}`, `Version ${m.version}`, m.audience, new Date().toISOString().slice(0, 10)].filter(Boolean).join('  ·  ');
function sheet(w: number, h: number) {
  const out = document.createElement('canvas');
  out.width = w; out.height = h;
  const c = out.getContext('2d')!;
  c.fillStyle = PAPER; c.fillRect(0, 0, w, h);
  return [out, c] as const;
}
/** The label is drawn into every image so it travels with it. */
function label(c: CanvasRenderingContext2D, y: number, text: string, m: Meta) {
  c.textAlign = 'left';
  c.fillStyle = '#a34524'; c.font = `600 34px ${FONT}`; c.fillText(text, 48, y);
  c.fillStyle = '#45413e'; c.font = `26px ${FONT}`; c.fillText(footer(m), 48, y + 44);
}

export function exportPng(face: Face, stage: Stage, m: Meta) {
  const W = 1200, H = 1500, [out, c] = sheet(W, H + 120);
  c.drawImage(draw(face, stage, W, H), 0, 0);
  label(c, H + 44, 'COMPOSITE, NOT A PHOTOGRAPH', m);
  save(out, fileName(m, m.audience.toLowerCase()));
}

/** One page of the same face with the changes a person can make to their looks. */
export function exportVariants(face: Face, m: Meta) {
  const variants: [string, Partial<Face>][] = [
    ['As described', {}],
    face.beard ? ['Clean shaven', { beard: 0 }] : ['With a beard', { beard: 3 }],
    face.glasses ? ['Without glasses', { glasses: false }] : ['With glasses', { glasses: true }],
    face.hair === 1 ? ['Longer hair', { hair: 2 }] : ['Short hair', { hair: 1 }],
    face.hair === 0 ? ['Full beard', { beard: 4 }] : ['Shaved head', { hair: 0 }],
    ['About 15 years older', { age: Math.min(1, face.age + .27) }],
  ];
  const w = 600, h = 750, [out, c] = sheet(w * 3, h * 2 + 120 + 2 * 56);
  variants.forEach(([name, change], i) => {
    const x = (i % 3) * w, y = Math.floor(i / 3) * (h + 56);
    c.drawImage(draw({ ...face, ...change }, 'sketch', w, h), x, y);
    c.fillStyle = '#1f1d1c'; c.font = `600 28px ${FONT}`; c.textAlign = 'center'; c.fillText(name, x + w / 2, y + h + 34);
  });
  label(c, h * 2 + 2 * 56 + 44, 'COMPOSITES, NOT PHOTOGRAPHS', m);
  save(out, fileName(m, 'variants'));
}

function wrap(c: CanvasRenderingContext2D, text: string, x: number, y: number, width: number, lineHeight: number) {
  for (const para of text.split('\n')) {
    let row = '';
    for (const word of para.split(' ')) {
      if (row && c.measureText(`${row} ${word}`).width > width) { c.fillText(row, x, y); y += lineHeight; row = word; } else row = row ? `${row} ${word}` : word;
    }
    c.fillText(row, x, y); y += lineHeight;
  }
  return y;
}

/** A public notice in English and Bangla. Always the sketch. */
export function exportNotice(face: Face, s: Pick<State, 'caseId' | 'version' | 'kind' | 'description' | 'contact'>) {
  const W = 1200, missing = s.kind === 'Missing person', [out, c] = sheet(W, 2000);
  c.fillStyle = '#1f1d1c'; c.textAlign = 'center';
  c.font = `700 76px ${FONT}`; c.fillText(missing ? 'MISSING' : 'DO YOU KNOW THIS PERSON?', W / 2, 120, W - 96);
  c.font = `600 64px ${FONT}`; c.fillText(missing ? 'নিখোঁজ' : 'এই ব্যক্তিকে চেনেন?', W / 2, 206);
  c.drawImage(draw(face, 'sketch', 1000, 1250), 100, 240);
  c.fillStyle = '#a34524'; c.font = `600 30px ${FONT}`;
  c.fillText('This is a drawing made from a description, not a photograph.', W / 2, 1540);
  c.fillText('এটি বর্ণনা থেকে আঁকা ছবি, আলোকচিত্র নয়।', W / 2, 1584);
  c.fillStyle = '#1f1d1c'; c.textAlign = 'left'; c.font = `32px ${FONT}`;
  let y = wrap(c, s.description || '[Description]', 96, 1668, W - 192, 44) + 16;
  c.font = `600 34px ${FONT}`;
  y = wrap(c, s.contact || '[Who to contact]', 96, y, W - 192, 46);
  c.fillStyle = '#625e5b'; c.font = `24px ${FONT}`;
  c.fillText(footer({ caseId: s.caseId, version: s.version, audience: 'Public notice' }), 96, y + 36);
  // Trim the page to what was written.
  const [page, pc] = sheet(W, Math.round(y + 84));
  pc.drawImage(out, 0, 0);
  save(page, fileName({ caseId: s.caseId, version: s.version, audience: '' }, 'notice'));
}
