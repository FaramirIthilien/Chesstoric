import { defineConfig } from 'vite';

// base relativa: el build funciona igual en la raíz de un dominio o en una subcarpeta
// (GitHub Pages publica en https://<usuario>.github.io/Chesstoric/).
export default defineConfig({
  base: './',
});
