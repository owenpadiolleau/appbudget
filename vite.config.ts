/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

// L'app est publiée sur GitHub Pages sous /appbudget/
export default defineConfig({
  base: '/appbudget/',
  plugins: [react(), tailwindcss()],
  test: {
    environment: 'node',
  },
});
