import fs from 'node:fs';
import { calculateLayout } from '../src/layout.js';
fs.writeFileSync(new URL('./layout.json', import.meta.url), JSON.stringify(calculateLayout(), null, 2));
