/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';

// L'app est publiée sur GitHub Pages sous /appbudget/
export default defineConfig({
  base: '/appbudget/',
  // Date de mise en ligne, affichée en bas de l'onglet Compte (« Dernière mise à jour le … »).
  define: { __BUILD_TIME__: JSON.stringify(new Date().toISOString()) },
  plugins: [
    react(),
    tailwindcss(),
    // App installable (écran d'accueil), utilisable hors connexion, mise à jour automatique.
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg', 'apple-touch-icon.png'],
      manifest: {
        name: 'repère',
        short_name: 'repère',
        description: 'Chaque mois, tu sais où tu en es. Ton budget et ton épargne, sur ton appareil.',
        lang: 'fr',
        start_url: '/appbudget/',
        scope: '/appbudget/',
        display: 'standalone',
        background_color: '#F6F1E9',
        theme_color: '#F6F1E9',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // Le lecteur PDF (pdf.js) est gros : on le met aussi en cache pour l'import hors connexion.
        maximumFileSizeToCacheInBytes: 3 * 1024 * 1024,
        globPatterns: ['**/*.{js,mjs,css,html,svg,png,woff2}'],
      },
    }),
  ],
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
  },
});
