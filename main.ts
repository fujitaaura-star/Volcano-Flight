// Volcano Run, entry for make.fun best-flight-game-20261126-0057 (Node 22,
// standard library only).
//
// main.ts hands the game in: it copies this repository's game/ and
// screenshots/ to /output and writes /output/dossier.json with the vendored
// make.fun library. The program runs twice in the grader and both runs must
// write the same bytes: the copies are made in sorted order, and no clock,
// random value or network call feeds any output.
//
// Outside the grader's container, MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { copyFileSync, existsSync, mkdirSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

/** The scorer's own caps: the text cap shapes the dossier's bytes, the rest refuse. */
const TEXT_MAX_BYTES = 163_840;
const SCREENSHOT_CAPS = { max: 4, max_bytes: 262_144 };
const GAME_CAPS = { game_max_files: 993, game_max_bytes: 50_331_648, game_path_max_bytes: 1000 };
const IMAGE_NAME = /^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/;

/** Copy one directory tree into `to`, in sorted order, skipping dot-names. Returns the file count. */
function copyTree(from: string, to: string): number {
  if (!existsSync(from)) return 0;
  mkdirSync(to, { recursive: true });
  let count = 0;
  for (const name of [...readdirSync(from)].sort()) {
    if (name.startsWith('.')) continue;
    const path = join(from, name);
    const dest = join(to, name);
    if (statSync(path).isDirectory()) count += copyTree(path, dest);
    else if (statSync(path).isFile()) {
      copyFileSync(path, dest);
      count += 1;
    }
  }
  return count;
}

const gameFiles = copyTree(join(here, 'game'), join(out, 'game'));
if (!existsSync(join(out, 'game', 'index.html'))) {
  process.stderr.write('volcano run: game/ holds no index.html: the page is the entry\n');
  process.exit(1);
}

const shotDir = join(here, 'screenshots');
const shots = existsSync(shotDir)
  ? [...readdirSync(shotDir)].sort().filter((n) => !n.startsWith('.') && statSync(join(shotDir, n)).isFile())
  : [];
if (shots.length < 3 || shots.length > 4) {
  process.stderr.write(`volcano run: screenshots/ holds ${shots.length} image${shots.length === 1 ? '' : 's'}: hand in 3 or 4, real renders of the game\n`);
  process.exit(1);
}
for (const name of shots) {
  if (!IMAGE_NAME.test(name)) {
    process.stderr.write(`volcano run: screenshots/${name}: a name is letters, digits and . _ -, 1 to 128 characters\n`);
    process.exit(1);
  }
}
mkdirSync(join(out, 'screenshots'), { recursive: true });
for (const name of shots) copyFileSync(join(shotDir, name), join(out, 'screenshots', name));

// The dossier is written last: the scorer rebuilds it from this /output and compares bytes.
writeFileSync(
  join(out, 'dossier.json'),
  buildDossier(out, { text_max_bytes: TEXT_MAX_BYTES, screenshots: SCREENSHOT_CAPS, ...GAME_CAPS }),
);

process.stdout.write(
  `volcano run: copied game/ (${gameFiles} files) and screenshots/ (${shots.length} images: ${shots.join(', ')}) and wrote ${join(out, 'dossier.json')}\n`,
);
