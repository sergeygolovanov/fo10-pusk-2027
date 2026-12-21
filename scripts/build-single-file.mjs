/**
 * Упаковывает продакшн-сборку Vite в один автономный HTML-файл:
 * JS-модуль, CSS и favicon встраиваются прямо в разметку. Такой файл можно
 * отправить друзьям — он открывается двойным кликом в браузере (file://),
 * без сервера и интернета.
 * Запуск: npm run build:single
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const dist = resolve(root, 'dist');
const indexPath = resolve(dist, 'index.html');
if (!existsSync(indexPath)) {
  throw new Error('Нет dist/index.html — сначала выполните npm run build');
}

let html = readFileSync(indexPath, 'utf8');

const readAsset = (ref) => {
  const clean = ref.replace(/^\.\//, '').replace(/^\//, '');
  const file = resolve(dist, clean);
  if (!existsSync(file)) throw new Error(`Не найден ассет сборки: ${ref}`);
  return readFileSync(file, 'utf8');
};

// 1. CSS: <link rel="stylesheet" href="./assets/....css"> → <style>…</style>
let inlinedCss = 0;
html = html.replace(/<link\b[^>]*rel="stylesheet"[^>]*>/g, (tag) => {
  const href = /\bhref="([^"]+)"/.exec(tag)?.[1];
  if (!href) return tag;
  inlinedCss += 1;
  return `<style>\n${readAsset(href)}\n</style>`;
});

// 2. JS: <script type="module" src="./assets/....js"></script> → встроенный модуль
let inlinedJs = 0;
html = html.replace(/<script\b[^>]*type="module"[^>]*><\/script>/g, (tag) => {
  const src = /\bsrc="([^"]+)"/.exec(tag)?.[1];
  if (!src) return tag;
  inlinedJs += 1;
  // Внутри инлайн-скрипта последовательность </script> недопустима — экранируем.
  const js = readAsset(src).replace(/<\/script/gi, '<\\/script');
  return `<script type="module">\n${js}\n</script>`;
});

if (inlinedJs === 0) {
  throw new Error('В dist/index.html не найден модульный скрипт для встраивания');
}

// 3. Убираем внешние modulepreload-ссылки, если Vite их добавил.
html = html.replace(/<link\b[^>]*rel="modulepreload"[^>]*>/g, '');

// 4. Favicon → data URI, чтобы файл был полностью автономным.
const faviconPath = resolve(dist, 'favicon.svg');
if (existsSync(faviconPath)) {
  const dataUri = `data:image/svg+xml;base64,${Buffer.from(readFileSync(faviconPath)).toString('base64')}`;
  html = html.replace(/<link\b[^>]*rel="icon"[^>]*>/g, `<link rel="icon" type="image/svg+xml" href="${dataUri}" />`);
}

const outFile = resolve(dist, process.argv[2] ?? 'fo10-pusk-2027.html');
writeFileSync(outFile, html, 'utf8');
const sizeKb = (Buffer.byteLength(html, 'utf8') / 1024).toFixed(0);
console.log(`Готов один файл: ${outFile} (${sizeKb} КБ, CSS: ${inlinedCss}, JS: ${inlinedJs})`);
console.log('Отправьте его друзьям — открывается двойным кликом в браузере, интернет не нужен.');
