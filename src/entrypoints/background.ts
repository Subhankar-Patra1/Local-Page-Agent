import { defineBackground } from 'wxt/sandbox';

export default defineBackground(() => {
  console.log('✅ Background proxy ready for Ollama');

  // Open side panel when the extension icon is clicked
  chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true });

  /**
   * Why this proxy exists:
   * Content scripts face CORS restrictions when calling http://localhost:11434
   * because the request origin is chrome-extension://<id>, which Ollama rejects.
   * Background service workers are NOT subject to CORS for host_permission URLs,
   * so we proxy all Ollama calls through here.
   */
  chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
    if (msg.type === 'OLLAMA_CHAT') {
      console.log('🔀 Proxying Ollama request for model:', msg.payload?.model);

      fetch('http://127.0.0.1:11434/v1/chat/completions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...msg.payload,
          stream: false, // streaming requires ReadableStream bridging — keep simple for now
        }),
      })
        .then((res) => {
          if (!res.ok) throw new Error(`Ollama HTTP ${res.status}: ${res.statusText}`);
          return res.json();
        })
        .then((data) => sendResponse({ success: true, data }))
        .catch((err) => {
          console.error('❌ Ollama proxy error:', err.message);
          sendResponse({
            success: false,
            error: err.message.includes('Failed to fetch')
              ? 'Cannot reach Ollama. Make sure it is running: `ollama serve`'
              : err.message,
          });
        });

      return true; // keep message channel open for async response
    }
  });
});