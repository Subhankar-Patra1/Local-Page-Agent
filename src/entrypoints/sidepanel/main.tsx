import React, { useState } from 'react';
import ReactDOM from 'react-dom/client';
import './style.css';

function SidePanel() {
  const [command, setCommand] = useState('');
  const [status, setStatus] = useState('');

  const runCommand = async () => {
    if (!command.trim()) return;
    
    setStatus('Running...');

    try {
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      
      chrome.tabs.sendMessage(tab.id!, {
        type: 'RUN_PAGE_AGENT',
        command: command.trim(),
      }, (response) => {
        if (response?.success) {
          setStatus(`✅ Done`);
        } else {
          setStatus(`❌ ${response?.error || 'Failed'}`);
        }
      });
    } catch (err) {
      setStatus('❌ Error sending message');
    }
  };

  return (
    <div className="w-96 min-h-screen bg-zinc-950 text-white p-6 flex flex-col">
      <h1 className="text-2xl font-bold mb-6 flex items-center gap-2">
        <span className="text-emerald-400">◉</span> Local Page Agent
      </h1>
      
      <textarea
        className="flex-1 bg-zinc-900 rounded-2xl p-4 text-sm resize-none focus:outline-none focus:ring-2 focus:ring-blue-500"
        placeholder="Type your command... e.g. scroll down slowly"
        value={command}
        onChange={(e) => setCommand(e.target.value)}
        onKeyDown={(e) => e.key === 'Enter' && !e.shiftKey && (e.preventDefault(), runCommand())}
      />

      <button
        onClick={runCommand}
        className="mt-4 bg-emerald-600 hover:bg-emerald-500 py-3 rounded-2xl font-medium transition"
      >
        Execute Command
      </button>

      <p className="text-sm mt-3 text-center">{status}</p>
    </div>
  );
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <SidePanel />
  </React.StrictMode>
);