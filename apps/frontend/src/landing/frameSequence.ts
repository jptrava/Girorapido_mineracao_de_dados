/**
 * Carregamento de uma sequência de frames para animação controlada por scroll.
 *
 * Estratégia de memória:
 * - Os arquivos comprimidos (webp, ~60 KB cada) são baixados progressivamente
 *   como Blob, priorizando os frames próximos da posição atual.
 * - Só uma janela pequena de frames fica decodificada (ImageBitmap) ao mesmo
 *   tempo, num cache LRU com limite fixo. Um frame 1600×900 decodificado ocupa
 *   ~5,7 MB; os 192 frames decodificados passariam de 1 GB.
 * - Bitmaps removidos do cache são liberados com `close()`.
 */

/** Frames de origem têm barras pretas laterais embutidas (x < 125 e x > 1475 em 1600px). */
const CROP_LEFT = 128 / 1600;
const CROP_WIDTH = 1344 / 1600;

export interface DrawableFrame {
  image: CanvasImageSource;
  sx: number;
  sy: number;
  sw: number;
  sh: number;
}

export interface SequenceOptions {
  /** Máximo de frames decodificados simultaneamente. */
  cacheSize: number;
  /** 1 = todos os frames; 2 = um a cada dois (fallback para aparelhos com pouca memória). */
  stride: number;
  /** Downloads simultâneos. */
  fetchConcurrency: number;
}

/** Aspect ratio útil do frame (após o recorte das barras). */
export const FRAME_ASPECT = (CROP_WIDTH * 1600) / 900;

export function clamp01(value: number): number {
  return value < 0 ? 0 : value > 1 ? 1 : value;
}

/** Retângulo de destino que cobre `dstW × dstH` preservando o aspect ratio (object-fit: cover). */
export function coverRect(aspect: number, dstW: number, dstH: number) {
  let w = dstW;
  let h = dstW / aspect;
  if (h < dstH) {
    h = dstH;
    w = dstH * aspect;
  }
  return { x: (dstW - w) / 2, y: (dstH - h) / 2, w, h };
}

/** Opções conservadoras quando o aparelho indica pouca memória ou economia de dados. */
export function pickSequenceOptions(): SequenceOptions {
  const nav = navigator as Navigator & {
    deviceMemory?: number;
    connection?: { saveData?: boolean };
  };
  const lowMemory = (nav.deviceMemory ?? 8) <= 2;
  const saveData = nav.connection?.saveData === true;
  const smallScreen = window.matchMedia('(max-width: 767px)').matches;

  if (lowMemory || saveData) return { cacheSize: 6, stride: 2, fetchConcurrency: 2 };
  if (smallScreen) return { cacheSize: 10, stride: 1, fetchConcurrency: 3 };
  return { cacheSize: 16, stride: 1, fetchConcurrency: 4 };
}

type Entry = { frame: DrawableFrame; bitmap?: ImageBitmap; objectUrl?: string };

export class FrameSequence {
  private readonly blobs: (Blob | undefined)[];
  private readonly fetching = new Set<number>();
  private readonly failed = new Set<number>();
  private readonly decoding = new Set<number>();
  private readonly cache = new Map<number, Entry>();
  private readonly abort = new AbortController();
  private focusIndex = 0;
  private direction = 1;
  private decodeWidth = 1344;
  private decodeHeight = 900;
  private disposed = false;
  private bitmapCrop: boolean | undefined;

  constructor(
    private readonly urls: string[],
    private readonly options: SequenceOptions,
    private readonly onFrameReady: () => void,
  ) {
    this.blobs = new Array(urls.length);
  }

  get count(): number {
    return this.urls.length;
  }

  /** Tamanho em pixels de dispositivo em que os bitmaps devem ser decodificados. */
  setDecodeSize(width: number, height: number): void {
    // Nunca decodifica acima da resolução útil de origem; mantém o aspect ratio.
    const scale = Math.min(1, 1344 / width);
    this.decodeWidth = Math.max(1, Math.round(width * scale));
    this.decodeHeight = Math.max(1, Math.round(height * scale));
  }

  /** Informa a posição atual; reprioriza downloads e decodificação ao redor dela. */
  focus(index: number): void {
    const snapped = this.snap(index);
    if (snapped !== this.focusIndex) {
      this.direction = snapped > this.focusIndex ? 1 : -1;
      this.focusIndex = snapped;
    }
    this.pumpFetch();
    this.pumpDecode();
  }

  /** Frame decodificado mais próximo de `index`, ou null se nenhum está pronto. */
  nearest(index: number): { index: number; frame: DrawableFrame } | null {
    const target = this.snap(index);
    for (let d = 0; d < this.count; d++) {
      for (const i of d === 0 ? [target] : [target - d, target + d]) {
        const entry = this.cache.get(i);
        if (entry) {
          // Toque LRU: move para o fim da ordem de inserção.
          this.cache.delete(i);
          this.cache.set(i, entry);
          return { index: i, frame: entry.frame };
        }
      }
    }
    return null;
  }

  dispose(): void {
    this.disposed = true;
    this.abort.abort();
    for (const entry of this.cache.values()) this.release(entry);
    this.cache.clear();
    this.blobs.fill(undefined);
  }

  private snap(index: number): number {
    const stride = this.options.stride;
    const clamped = Math.max(0, Math.min(this.count - 1, Math.round(index)));
    return Math.min(this.count - 1, Math.round(clamped / stride) * stride);
  }

  /** Índices em ordem de prioridade: posição atual, depois alternando à frente/atrás (frente primeiro). */
  private *priorityOrder(): Generator<number> {
    const stride = this.options.stride;
    const ahead = this.direction;
    yield this.focusIndex;
    for (let d = stride; d < this.count; d += stride) {
      const a = this.focusIndex + d * ahead;
      const b = this.focusIndex - d * ahead;
      if (a >= 0 && a < this.count) yield a;
      if (b >= 0 && b < this.count) yield b;
    }
  }

  private pumpFetch(): void {
    if (this.disposed || this.fetching.size >= this.options.fetchConcurrency) return;
    for (const i of this.priorityOrder()) {
      if (this.fetching.size >= this.options.fetchConcurrency) return;
      if (this.blobs[i] || this.fetching.has(i) || this.failed.has(i)) continue;
      this.fetching.add(i);
      fetch(this.urls[i], { signal: this.abort.signal })
        .then((res) => {
          if (!res.ok) throw new Error(`HTTP ${res.status}`);
          return res.blob();
        })
        .then((blob) => {
          this.blobs[i] = blob;
        })
        .catch(() => {
          if (!this.disposed) this.failed.add(i);
        })
        .finally(() => {
          this.fetching.delete(i);
          if (this.disposed) return;
          this.pumpFetch();
          this.pumpDecode();
        });
    }
  }

  /** Decodifica a janela à frente do movimento (e um pouco atrás), respeitando o limite do cache. */
  private pumpDecode(): void {
    if (this.disposed) return;
    const stride = this.options.stride;
    const windowAhead = Math.max(2, Math.floor(this.options.cacheSize * 0.6));
    const windowBehind = Math.max(1, this.options.cacheSize - windowAhead - 2);
    const wanted: number[] = [];
    for (let k = 0; k <= windowAhead; k++) wanted.push(this.focusIndex + k * stride * this.direction);
    for (let k = 1; k <= windowBehind; k++) wanted.push(this.focusIndex - k * stride * this.direction);

    for (const i of wanted) {
      if (this.decoding.size >= 2) return;
      if (i < 0 || i >= this.count) continue;
      if (this.cache.has(i) || this.decoding.has(i)) continue;
      const blob = this.blobs[i];
      if (!blob) continue;
      this.decoding.add(i);
      this.decode(blob)
        .then((entry) => {
          if (this.disposed) {
            this.release(entry);
            return;
          }
          this.cache.set(i, entry);
          this.evict();
          this.onFrameReady();
        })
        .catch(() => this.failed.add(i))
        .finally(() => {
          this.decoding.delete(i);
          this.pumpDecode();
        });
    }
  }

  private evict(): void {
    while (this.cache.size > this.options.cacheSize) {
      // Remove o menos recente que não seja o frame em foco.
      let victim: number | undefined;
      for (const key of this.cache.keys()) {
        if (key !== this.focusIndex) {
          victim = key;
          break;
        }
      }
      if (victim === undefined) return;
      const entry = this.cache.get(victim)!;
      this.cache.delete(victim);
      this.release(entry);
    }
  }

  private release(entry: Entry): void {
    entry.bitmap?.close();
    if (entry.objectUrl) URL.revokeObjectURL(entry.objectUrl);
  }

  private async decode(blob: Blob): Promise<Entry> {
    if (this.bitmapCrop !== false && typeof createImageBitmap === 'function') {
      try {
        const entry = await this.decodeBitmap(blob);
        this.bitmapCrop = true;
        return entry;
      } catch (error) {
        // Navegadores sem suporte a recorte/resize em createImageBitmap passam a usar <img>.
        if (this.bitmapCrop === true) throw error;
        this.bitmapCrop = false;
      }
    }
    const objectUrl = URL.createObjectURL(blob);
    const img = new Image();
    img.src = objectUrl;
    await img.decode();
    const sx = img.naturalWidth * CROP_LEFT;
    return {
      frame: { image: img, sx, sy: 0, sw: img.naturalWidth * CROP_WIDTH, sh: img.naturalHeight },
      objectUrl,
    };
  }

  /** Recorta as barras e reduz para o tamanho de exibição já na decodificação. */
  private async decodeBitmap(blob: Blob): Promise<Entry> {
    // Os frames de origem têm 1600×900; o recorte usa essas proporções.
    const bitmap = await createImageBitmap(blob, 1600 * CROP_LEFT, 0, 1600 * CROP_WIDTH, 900, {
      resizeWidth: this.decodeWidth,
      resizeHeight: this.decodeHeight,
      resizeQuality: 'high',
    });
    return {
      frame: { image: bitmap, sx: 0, sy: 0, sw: bitmap.width, sh: bitmap.height },
      bitmap,
    };
  }
}
