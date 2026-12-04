// Copies the committed real-data logs (data/real, derived by scripts/fetch_data.py) into the site.
import { copyFileSync, mkdirSync } from 'node:fs';
mkdirSync('public/data', { recursive: true });
for (const name of ['machine.csv', 'reference.csv', 'sidecar.txt']) {
  copyFileSync(`../data/real/${name}`, `public/data/${name}`);
}
console.log('copied data/real -> public/data');
