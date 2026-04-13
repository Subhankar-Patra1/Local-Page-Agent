import { defineContentScript } from 'wxt/sandbox';
import { runAgent, type AgentStep } from '../agent';

export default defineContentScript({
  matches: ['<all_urls>'],
  runAt: 'document_end',

  main() {
    console.log('🚀 Local Page Agent injected');

    chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
      if (msg.type !== 'RUN_PAGE_AGENT') return;

      const command: string = msg.command;
      console.log('📨 Command received:', command);

      const steps: AgentStep[] = [];

      runAgent(command, (step: AgentStep) => {
        steps.push(step);
        console.log(`[agent:${step.type}]`, step.message);

        // Send live progress updates to the side panel
        chrome.runtime.sendMessage({ type: 'AGENT_STEP', step }).catch(() => {
          // Side panel may not be listening — ignore
        });
      })
        .then((finalMessage: string) => {
          sendResponse({ success: true, result: finalMessage, steps });
        })
        .catch((err: Error) => {
          console.error('❌ Agent error:', err);
          sendResponse({ success: false, error: err.message, steps });
        });

      return true; // keep channel open for async response
    });
  },
});