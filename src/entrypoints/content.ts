import { defineContentScript } from 'wxt/sandbox';
import { PageAgent } from 'page-agent';

export default defineContentScript({
  matches: ['<all_urls>'],
  runAt: 'document_end',

  main() {
    console.log('🚀 Page Agent initializing with qwen3:8b...');

    const agent = new PageAgent({
      baseURL: 'http://127.0.0.1:11434/v1',
      model: 'qwen3:8b',
      apiKey: 'ollama',
      temperature: 0.7,
      maxTokens: 2048,
    });

    (window as any).__LOCAL_AGENT__ = agent;

    console.log('✅ Page Agent ready');

    chrome.runtime.onMessage.addListener((msg: any, sender: any, sendResponse: (response?: any) => void) => {
      if (msg.type === 'RUN_PAGE_AGENT') {
        console.log('📨 Received command:', msg.command);

        const agentInstance = (window as any).__LOCAL_AGENT__;
        if (!agentInstance) {
          sendResponse({ success: false, error: 'Agent not ready' });
          return true;
        }

        agentInstance.execute(msg.command)
          .then((result: any) => {
            console.log('✅ Success:', result);
            sendResponse({ success: true, result: result?.message || 'Task completed' });
          })
          .catch((err: any) => {
            console.error('❌ Agent error:', err);
            sendResponse({ 
              success: false, 
              error: err.message?.includes('Failed to fetch') 
                ? 'Cannot connect to Ollama. Make sure Ollama is running with: set OLLAMA_ORIGINS=chrome-extension://* && ollama serve'
                : err.message || 'Unknown error' 
            });
          });

        return true;
      }
    });
  },
});