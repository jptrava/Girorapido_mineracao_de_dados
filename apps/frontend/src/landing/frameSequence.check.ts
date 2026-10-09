/**
 * Verificação rápida da lógica do carregador de frames (sem navegador).
 * Rodar: node --experimental-transform-types src/landing/frameSequence.check.ts
 */
import assert from 'node:assert/strict';
import { FrameSequence, clamp01, coverRect } from './frameSequence.ts';

// coverRect: cobre o destino sem distorcer.
const wide = coverRect(1.5, 1920, 900);
assert.equal(wide.w, 1920);
assert.ok(wide.h >= 900 && Math.abs(wide.w / wide.h - 1.5) < 1e-9);
const tall = coverRect(1.5, 390, 844);
assert.equal(tall.h, 844);
assert.ok(tall.w >= 390 && Math.abs(tall.w / tall.h - 1.5) < 1e-9);
assert.equal(clamp01(-1), 0);
assert.equal(clamp01(2), 1);

// Ambiente mínimo: fetch e createImageBitmap falsos.
let open = 0;
let closed = 0;
const g = globalThis as Record<string, unknown>;
g.fetch = async () => ({ ok: true, blob: async () => new Blob(['x']) });
g.createImageBitmap = async (_blob: Blob, ...args: unknown[]) => {
  const options = args[4] as { resizeWidth: number; resizeHeight: number };
  open++;
  return {
    width: options.resizeWidth,
    height: options.resizeHeight,
    close: () => closed++,
  };
};

const tick = () => new Promise((resolve) => setTimeout(resolve, 0));
const urls = Array.from({ length: 40 }, (_, i) => `/f${i}.webp`);
const seq = new FrameSequence(urls, { cacheSize: 6, stride: 1, fetchConcurrency: 4 }, () => {});

for (const position of [0, 5, 10, 20, 39, 30, 12, 0]) {
  for (let k = 0; k < 30; k++) {
    seq.focus(position);
    await tick();
  }
  const hit = seq.nearest(position);
  assert.ok(hit, `frame perto de ${position} deveria estar decodificado`);
  assert.equal(hit.index, position, 'frame exato decodificado após estabilizar');
  assert.ok(open - closed <= 6, `cache estourou: ${open - closed} bitmaps vivos`);
}

seq.dispose();
assert.equal(open, closed, 'dispose libera todos os bitmaps');

// stride 2: só índices pares são usados.
const half = new FrameSequence(urls, { cacheSize: 4, stride: 2, fetchConcurrency: 2 }, () => {});
for (let k = 0; k < 30; k++) {
  half.focus(7);
  await tick();
}
assert.equal(half.nearest(7)?.index! % 2, 0);
half.dispose();

console.log('frameSequence: ok');
