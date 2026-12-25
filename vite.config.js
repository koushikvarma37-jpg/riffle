import { copyFileSync, existsSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// The on-device person check needs three small models. They ship inside an npm package,
// so they are copied into public/ rather than kept with the source.
const root = import.meta.dirname;
const models = join(root, 'node_modules/@vladmandic/human/models');
mkdirSync(join(root, 'public/detect'), { recursive: true });
for (const name of ['blazeface', 'centernet', 'movenet-lightning'])
  for (const ext of ['json', 'bin']) {
    const to = join(root, 'public/detect', `${name}.${ext}`);
    if (!existsSync(to)) copyFileSync(join(models, `${name}.${ext}`), to);
  }

export default defineConfig({ plugins: [react()], build: { target: 'es2022' } });
