// Build step: writes dist/theme.css from the token source.
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { renderThemeCss } from './css.js';

const dist = join(dirname(fileURLToPath(import.meta.url)));
mkdirSync(dist, { recursive: true });
writeFileSync(join(dist, 'theme.css'), renderThemeCss());
