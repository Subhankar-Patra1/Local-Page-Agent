import { defineConfig } from 'wxt';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  srcDir: 'src',
  manifest: {
    name: "Local Page Agent",
    description: "In-page AI automation with local Ollama (qwen3:8b)",
    version: "1.0.0",
    action: {},
    permissions: ["sidePanel", "activeTab"],
    host_permissions: [
      "http://127.0.0.1:11434/*",
      "http://localhost:11434/*"
    ],
    side_panel: {
      default_path: "sidepanel.html"
    }
  },
  runner: {
    startUrls: ["https://example.com"],
  },
  vite: () => ({
    plugins: [tailwindcss()],
  }),
});