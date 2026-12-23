import type { Worker } from 'tesseract.js';

const MAX_SIDE = 3200;
const MAX_PIXELS = 4_800_000;
const TARGET_WIDTH = 1480;
const MAX_ENLARGEMENT = 2;
const TIMEOUT_MS = 45_000;

// Bound the temporary canvas on mobile. The original file is uploaded unchanged.
async function pageImage(file: File) {
  const image = new Image();
  const url = URL.createObjectURL(file);
  try {
    image.src = url;
    await image.decode();
    const { naturalWidth: width, naturalHeight: height } = image;
    const scale = Math.min(
      MAX_ENLARGEMENT,
      TARGET_WIDTH / width,
      MAX_SIDE / height,
      Math.sqrt(MAX_PIXELS / (width * height)),
    );
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(width * scale));
    canvas.height = Math.max(1, Math.round(height * scale));
    const context = canvas.getContext('2d');
    if (!context) throw Error('canvas');
    context.fillStyle = 'white';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    return canvas;
  } finally {
    URL.revokeObjectURL(url);
  }
}

async function startReader() {
  const { createWorker, OEM, PSM } = await import('tesseract.js');
  const base = new URL('/ocr', window.location.origin).href;
  const worker = await createWorker(['kor', 'eng'], OEM.LSTM_ONLY, {
    workerPath: base + '/worker.min.js',
    corePath: base,
    langPath: base,
    workerBlobURL: false,
    // The worker also rejects the pending job. Handle that rejection in read().
    errorHandler: () => {},
  });
  try {
    await worker.setParameters({ tessedit_pageseg_mode: PSM.SINGLE_BLOCK });
    return worker;
  } catch (error) {
    await worker.terminate();
    throw error;
  }
}

// One worker per save, reused sequentially for all selected photos.
export function createPhotoReader() {
  let engine: Promise<Worker> | undefined;
  let unavailable = false;
  function close() {
    void engine?.then((worker) => worker.terminate()).catch(() => {});
    engine = undefined;
  }
  async function read(file: File): Promise<string> {
    if (unavailable) return '';
    let timer: ReturnType<typeof setTimeout> | undefined;
    const timeout = new Promise<never>((_, reject) => {
      timer = setTimeout(() => {
        unavailable = true;
        close();
        reject(Error('timeout'));
      }, TIMEOUT_MS);
    });
    try {
      engine ??= startReader().catch((error) => {
        unavailable = true;
        throw error;
      });
      const worker = await Promise.race([engine, timeout]);
      const canvas = await Promise.race([pageImage(file), timeout]);
      try {
        const { data } = await Promise.race([worker.recognize(canvas), timeout]);
        return data.text;
      } finally {
        canvas.width = canvas.height = 0;
      }
    } finally {
      clearTimeout(timer);
    }
  }
  return { read, close };
}
