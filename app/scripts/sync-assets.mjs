import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const appDir = path.resolve(__dirname, '..');
const srcPublic = path.resolve(appDir, '..', 'public');
const dstStatic = path.resolve(appDir, 'public', 'static');

const DIRS = ['bg', 'icons', 'master'];

function syncDir(srcDir, dstDir) {
  if (!fs.existsSync(srcDir)) return { copied: 0, skipped: 0 };
  fs.mkdirSync(dstDir, { recursive: true });
  let copied = 0;
  let skipped = 0;

  const entries = fs.readdirSync(srcDir, { withFileTypes: true });
  const expectedNames = new Set(entries.map((e) => e.name));

  // Remove stale entries no longer in source
  for (const existing of fs.readdirSync(dstDir, { withFileTypes: true })) {
    if (!expectedNames.has(existing.name)) {
      fs.rmSync(path.join(dstDir, existing.name), { recursive: true, force: true });
    }
  }

  for (const entry of entries) {
    const sPath = path.join(srcDir, entry.name);
    const dPath = path.join(dstDir, entry.name);
    if (entry.isDirectory()) {
      const sub = syncDir(sPath, dPath);
      copied += sub.copied;
      skipped += sub.skipped;
    } else if (entry.isFile()) {
      const sStat = fs.statSync(sPath);
      if (fs.existsSync(dPath)) {
        const dStat = fs.statSync(dPath);
        // Compare master data by content. Keep large images on the metadata fast path.
        if (dStat.size === sStat.size && (entry.name.endsWith('.json')
          ? fs.readFileSync(sPath).equals(fs.readFileSync(dPath))
          : Math.abs(dStat.mtimeMs - sStat.mtimeMs) < 0.01)) {
          skipped++;
          continue;
        }
      }
      fs.copyFileSync(sPath, dPath);
      fs.utimesSync(dPath, sStat.atimeMs / 1000, sStat.mtimeMs / 1000);
      copied++;
    }
  }
  return { copied, skipped };
}

let totalCopied = 0;
let totalSkipped = 0;
for (const dir of DIRS) {
  const res = syncDir(path.join(srcPublic, dir), path.join(dstStatic, dir));
  totalCopied += res.copied;
  totalSkipped += res.skipped;
}
console.log(`[sync-assets] copied ${totalCopied} files, skipped ${totalSkipped} unchanged files.`);
