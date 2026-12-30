import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';

const politica = "default-src 'none'; script-src 'self'; worker-src 'self'; style-src 'self'; img-src 'self' data:; font-src 'self'; connect-src 'none'; base-uri 'none'; form-action 'none'";

const csp: Plugin = {
  name: 'politica-de-contenido',
  apply: 'build',
  transformIndexHtml: () => [{ tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content: politica }, injectTo: 'head-prepend' }],
};

export default defineConfig({ base: './', plugins: [react(), csp], build: { assetsInlineLimit: 0 } });
