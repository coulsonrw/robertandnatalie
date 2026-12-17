#!/usr/bin/env node
// Program artwork pipeline. Every owner-supplied PDF in assets/programs/ is rasterised with poppler
// (pdftoppm), resampled with ffmpeg (Lanczos) and written to src/img/programs/ as WebP at 480, 720,
// 960 and 1200 px wide plus one JPEG fallback. The manifest beside the sources
// (assets/programs/manifest.json) records the source checksum and every rendition; the build reads it
// for the srcset and the reserved dimensions. A program's id is its PDF's file name.
//   npm run programs
// Needs pdfinfo and pdftoppm (poppler-utils) and ffmpeg on the PATH. The renditions are committed, so
// the build, the tests and CI need none of them.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SOURCES = path.join(ROOT, 'assets', 'programs');
const OUT = path.join(ROOT, 'src', 'img', 'programs');
const WIDTHS = [480, 720, 960, 1200];
const FALLBACK_WIDTH = 960;
// The master is twice the largest rendition so that every rendition is a true downscale.
const MASTER_WIDTH = 2400;
const WEBP_QUALITY = 86;
const JPEG_QSCALE = 3;

function run(cmd, args) {
  try {
    return execFileSync(cmd, args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  } catch (e) {
    if (e.code === 'ENOENT') throw new Error(`${cmd} was not found on the PATH (install poppler-utils and ffmpeg).`);
    throw new Error(`${cmd} failed: ${(e.stderr || e.message).toString().trim()}`);
  }
}

function pageInfo(pdf) {
  const info = run('pdfinfo', [pdf]);
  const pages = Number(/^Pages:\s+(\d+)/m.exec(info)?.[1]);
  const size = /^Page size:\s+([\d.]+) x ([\d.]+) pts/m.exec(info);
  if (!pages || !size) throw new Error(`could not read the page count and size of ${path.basename(pdf)}`);
  return { pages, width: Number(size[1]), height: Number(size[2]) };
}

function encode(master, file, width, height, codecArgs) {
  run('ffmpeg', ['-loglevel', 'error', '-y', '-i', master, '-vf', `scale=${width}:${height}:flags=lanczos`, '-frames:v', '1', '-map_metadata', '-1', ...codecArgs, file]);
  return fs.statSync(file).size;
}

const pdfs = fs.readdirSync(SOURCES).filter((f) => f.toLowerCase().endsWith('.pdf')).sort();
if (!pdfs.length) { console.log('No PDFs in assets/programs/. Nothing to do.'); process.exit(0); }

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'programs-'));
fs.mkdirSync(OUT, { recursive: true });
const manifest = { widths: WIDTHS, programs: {} };
try {
  for (const file of pdfs) {
    const id = path.basename(file, path.extname(file));
    const pdf = path.join(SOURCES, file);
    const page = pageInfo(pdf);
    if (page.pages > 1) console.warn(`warning: ${file} has ${page.pages} pages; only the first is rendered.`);
    const heightFor = (w) => Math.round((w * page.height) / page.width);
    run('pdftoppm', ['-f', '1', '-l', '1', '-singlefile', '-png', '-scale-to-x', String(MASTER_WIDTH), '-scale-to-y', String(heightFor(MASTER_WIDTH)), pdf, path.join(tmp, id)]);
    const master = path.join(tmp, `${id}.png`);
    const sizes = WIDTHS.map((w) => {
      const webp = `${id}-${w}.webp`;
      const bytes = encode(master, path.join(OUT, webp), w, heightFor(w), ['-c:v', 'libwebp', '-preset', 'text', '-compression_level', '6', '-quality', String(WEBP_QUALITY)]);
      return { w, h: heightFor(w), webp, bytes };
    });
    const jpg = `${id}-${FALLBACK_WIDTH}.jpg`;
    const fallbackBytes = encode(master, path.join(OUT, jpg), FALLBACK_WIDTH, heightFor(FALLBACK_WIDTH), ['-c:v', 'mjpeg', '-pix_fmt', 'yuvj444p', '-q:v', String(JPEG_QSCALE)]);
    manifest.programs[id] = {
      source: `assets/programs/${file}`,
      sha256: crypto.createHash('sha256').update(fs.readFileSync(pdf)).digest('hex'),
      pages: page.pages,
      pagePoints: [page.width, page.height],
      sizes,
      fallback: { w: FALLBACK_WIDTH, h: heightFor(FALLBACK_WIDTH), jpg, bytes: fallbackBytes },
    };
    console.log(`${id}: ${page.width}×${page.height} pt, ${page.pages} page(s) → ${sizes.map((s) => `${s.w}w ${Math.round(s.bytes / 1024)} KB`).join(', ')}; JPEG fallback ${FALLBACK_WIDTH}w ${Math.round(fallbackBytes / 1024)} KB`);
  }
} catch (e) {
  console.error(`error: ${e.message}`);
  process.exitCode = 1;
} finally {
  fs.rmSync(tmp, { recursive: true, force: true });
}
if (!process.exitCode) {
  fs.writeFileSync(path.join(SOURCES, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
  console.log('Wrote assets/programs/manifest.json');
}
