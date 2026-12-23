// Build separado do modo campanha (não substitui o app do jogo):
//   npm run build:campanha  →  pasta dist-campanha/ com campanha.html como entrada.
import { defineConfig, mergeConfig } from 'vite';
import base from './vite.config.ts';

export default mergeConfig(
  base,
  defineConfig({
    build: {
      outDir: 'dist-campanha',
      emptyOutDir: true,
      rollupOptions: {
        input: 'campanha.html',
      },
    },
  }),
);
