import { defineContentScript } from 'wxt/sandbox';
import { PageAgent } from 'page-agent';

export default defineContentScript({
  matches: ['<all_urls>'],
  runAt: 'document_end',

  main() {
    console.log('🚀 Page Agent starting...');

    const agent = new PageAgent({
      baseURL: 'http://127.0.0.1:11434/v1',
      model: 'qwen3:8b',
      apiKey: 'ollama',
      temperature: 0.7,
    });

    (window as any).__LOCAL_AGENT__ = agent;

    console.log('✅ Page Agent created with qwen3:8b');

    chrome.runtime.onMessage.addListener((msg: any, sender: any, sendResponse: (response?: any) => void) => {
      if (msg.type === 'RUN_PAGE_AGENT') {
        console.log('📨 Command received from sidebar:', msg.command);

        const agentInstance = (window as any).__LOCAL_AGENT__;
        if (!agentInstance) {
          console.error('❌ Agent instance not found');
          sendResponse({ success: false, error: 'Agent not initialized' });
          return true;
        }

        agentInstance.execute(msg.command)
          .then((result: any) => {
            console.log('✅ Agent executed successfully:', result);
            sendResponse({ success: true, result: result?.message || 'Done' });
          })
          .catch((err: any) => {
            console.error('❌ Page Agent failed:', err);
            sendResponse({ 
              success: false, 
              error: err.message || 'Connection failed - check Ollama is running' 
            });
          });

        return true;
      }
    });
  },
});