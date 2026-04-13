import React, { useState } from 'react';
import ReactDOM from 'react-dom/client';
import './style.css';

function SidePanel() {
  const [command, setCommand] = useState('');
  const [status, setStatus] = useState('');

  const runCommand = async () => {
    setStatus('Running...');
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });

    chrome.tabs.sendMessage(tab.id!, {
      type: 'RUN_PAGE_AGENT',
      command,
    }, (response) => {
      if (response?.success) {
        setStatus(`✅ Done: ${response.result || ''}`);
      } else {
        setStatus(`❌ ${response?.error || 'Failed'}`);
      }
    });
  };

  return (
    <div className="w-96 min-h-screen bg-zinc-950 text-white p-6 flex flex-col">
      <h1 className="text-2xl font-bold mb-6">Local Page Agent</h1>
      <textarea
        className="flex-1 bg-zinc-900 rounded-xl p-4 text-sm resize-none focus:outline-none"
        placeholder="Type command here... e.g. Fill the form and submit"
        value={command}
        onChange={(e) => setCommand(e.target.value)}
      />
      <button
        onClick={runCommand}
        className="mt-4 bg-blue-600 hover:bg-blue-700 py-3 px-6 rounded-xl font-medium"
      >
        Execute
      </button>
      <p className="text-xs text-zinc-400 mt-2">{status}</p>
    </div>
  );
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <SidePanel />
  </React.StrictMode>
);