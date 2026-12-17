import { copyFileSync, mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const resolve = createRequire(import.meta.url).resolve;
const destination = fileURLToPath(new URL('../public/ocr', import.meta.url));
mkdirSync(destination, { recursive: true });
function copy(pkg, relative, name) {
  const root = dirname(resolve(pkg + '/package.json'));
  copyFileSync(join(root, relative, name), join(destination, name));
}
copy('tesseract.js', 'dist', 'worker.min.js');
copy('tesseract.js', 'dist', 'worker.min.js.LICENSE.txt');
for (const variant of ['', '-simd', '-relaxedsimd']) {
  copy('tesseract.js-core', '', `tesseract-core${variant}-lstm.wasm.js`);
}
for (const lang of ['kor', 'eng']) {
  copy('@tesseract.js-data/' + lang, '4.0.0_best_int', lang + '.traineddata.gz');
}
