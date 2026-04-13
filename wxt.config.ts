import { defineConfig } from 'wxt';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  srcDir: 'src',
  vite: () => ({
    plugins: [tailwindcss()],
  }),
  manifest: {
    name: 'Local Page Agent',
    description: 'In-page AI automation with local Ollama (qwen3:8b)',
    version: '1.0.0',
    action: {},
    // "tabs" is required for chrome.tabs.query() used in the side panel
    permissions: ['sidePanel', 'activeTab', 'tabs'],
    host_permissions: [
      'http://127.0.0.1:11434/*',
      'http://localhost:11434/*',
    ],
    
  },
  runner: {
    startUrls: ['https://youtube.com'],
  },
});