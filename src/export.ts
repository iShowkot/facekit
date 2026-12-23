import { render, type Face, type Stage } from './engine/face';

/** Save the composite as a labelled PNG. The label is part of the image so it travels with it. */
export function exportPng(face: Face, stage: Stage, meta: { caseId: string; version: number; audience: string }) {
  const W = 1200, H = 1500, foot = 120;
  const drawing = document.createElement('canvas');
  render(drawing, { ...face, stage }, W, H);
  const out = document.createElement('canvas');
  out.width = W; out.height = H + foot;
  const c = out.getContext('2d')!;
  c.fillStyle = '#fdfcfa'; c.fillRect(0, 0, W, H + foot);
  c.drawImage(drawing, 0, 0);
  c.fillStyle = '#a34524'; c.font = '600 34px "Figtree Variable", system-ui, sans-serif';
  c.fillText('COMPOSITE, NOT A PHOTOGRAPH', 48, H + 44);
  c.fillStyle = '#45413e'; c.font = '26px "Figtree Variable", system-ui, sans-serif';
  const date = new Date().toISOString().slice(0, 10);
  c.fillText([meta.caseId && `Case ${meta.caseId}`, `Version ${meta.version}`, meta.audience, date].filter(Boolean).join('  ·  '), 48, H + 88);
  out.toBlob((blob) => {
    if (!blob) return;
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `facekit-${(meta.caseId || 'case').replace(/[^\w-]+/g, '-')}-v${meta.version}-${meta.audience.toLowerCase()}.png`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }, 'image/png');
}
