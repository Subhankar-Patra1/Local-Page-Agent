import { defineBackground } from 'wxt/sandbox';

export default defineBackground(() => {
  chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true });
  console.log('✅ Local Page Agent background ready');
});