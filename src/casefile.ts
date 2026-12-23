import type { State } from './store';

// A case file is the case as JSON, encrypted with a key made from the officer's password
// (PBKDF2, then AES-GCM). Without the password the file cannot be read.
const b64 = (b: ArrayBuffer | Uint8Array) => btoa(String.fromCharCode(...new Uint8Array(b instanceof Uint8Array ? b : new Uint8Array(b))));
const unb64 = (t: string) => Uint8Array.from(atob(t), (c) => c.charCodeAt(0));

async function keyFrom(password: string, salt: Uint8Array) {
  const raw = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', salt: salt as BufferSource, iterations: 310000, hash: 'SHA-256' }, raw, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}

export async function sealCase(data: Partial<State>, password: string): Promise<string> {
  const salt = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12));
  const body = await crypto.subtle.encrypt({ name: 'AES-GCM', iv: iv as BufferSource }, await keyFrom(password, salt), new TextEncoder().encode(JSON.stringify(data)));
  // Characters are joined in chunks because a long case would overflow one call.
  const bytes = new Uint8Array(body); let text = '';
  for (let i = 0; i < bytes.length; i += 8192) text += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return JSON.stringify({ facekit: 1, salt: b64(salt), iv: b64(iv), body: btoa(text) });
}

export async function unsealCase(text: string, password: string): Promise<Partial<State>> {
  const f = JSON.parse(text) as { facekit?: number; salt: string; iv: string; body: string };
  if (f.facekit !== 1) throw new Error('Not a Facekit case file');
  const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(f.iv) as BufferSource }, await keyFrom(password, unb64(f.salt)), unb64(f.body) as BufferSource);
  return JSON.parse(new TextDecoder().decode(plain)) as Partial<State>;
}

export async function saveCaseFile(data: Partial<State>, password: string, caseId: string) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([await sealCase(data, password)], { type: 'application/json' }));
  a.download = `${(caseId || 'case').replace(/[^\w-]+/g, '-')}.facekit`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

export const openCaseFile = async (file: File, password: string) => unsealCase(await file.text(), password);
