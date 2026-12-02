import { readdirSync, readFileSync, statSync } from 'node:fs';
import { extname, join } from 'node:path';
import process from 'node:process';

const ROOTS = ['src'];
const EXTENSIONS = new Set(['.ts', '.tsx', '.js', '.jsx', '.css', '.html', '.json']);
const MOJIBAKE = ['â‚¦', 'â€”', 'â€“', 'â€¦', 'â€¢', 'â†‘', 'â†“', 'â”€', 'Â·', 'âˆ’', 'â‰¥', 'âš¡', 'ðŸ'];

const hits = [];

function walk(dir) {
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    const st = statSync(full);
    if (st.isDirectory()) {
      walk(full);
    } else if (EXTENSIONS.has(extname(full))) {
      const content = readFileSync(full, 'utf8');
      for (const token of MOJIBAKE) {
        if (content.includes(token)) {
          hits.push(`${full}: contains "${token}"`);
        }
      }
    }
  }
}

for (const root of ROOTS) walk(root);

if (hits.length > 0) {
  console.error('Mojibake sequences detected:\n' + hits.map((h) => '  - ' + h).join('\n'));
  process.exit(1);
}
console.log('Encoding check passed.');
