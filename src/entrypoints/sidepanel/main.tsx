/// <reference types="vite/client" />
import React, { useState, useEffect, useRef } from 'react';
import ReactDOM from 'react-dom/client';
import './style.css';
import type { AgentStep } from '../../agent';

// ─── Step log entry ────────────────────────────────────────────────────────

const STEP_ICONS: Record<AgentStep['type'], string> = {
  thinking: '🧠',
  action: '⚡',
  result: '✔',
  error: '✘',
  done: '✅',
};

const STEP_COLORS: Record<AgentStep['type'], string> = {
  thinking: 'text-zinc-400',
  action: 'text-sky-400',
  result: 'text-emerald-400',
  error: 'text-red-400',
  done: 'text-emerald-300 font-semibold',
};

function StepEntry({ step }: { step: AgentStep }) {
  return (
    <div className={`flex gap-2 text-xs py-1 ${STEP_COLORS[step.type]}`}>
      <span className="shrink-0 w-4">{STEP_ICONS[step.type]}</span>
      <span className="break-all">{step.message}</span>
    </div>
  );
}

// ─── Main SidePanel component ──────────────────────────────────────────────

type RunState = 'idle' | 'running' | 'done' | 'error';

function SidePanel() {
  const [command, setCommand] = useState('');
  const [runState, setRunState] = useState<RunState>('idle');
  const [steps, setSteps] = useState<AgentStep[]>([]);
  const [finalMsg, setFinalMsg] = useState('');
  const logRef = useRef<HTMLDivElement>(null);

  // Auto-scroll log to bottom
  useEffect(() => {
    if (logRef.current) {
      logRef.current.scrollTop = logRef.current.scrollHeight;
    }
  }, [steps]);

  // Listen for live step updates pushed from content.ts
  useEffect(() => {
    const handler = (msg: any) => {
      if (msg.type === 'AGENT_STEP') {
        setSteps((prev) => [...prev, msg.step as AgentStep]);
      }
    };
    chrome.runtime.onMessage.addListener(handler);
    return () => chrome.runtime.onMessage.removeListener(handler);
  }, []);

  const runCommand = async () => {
    const trimmed = command.trim();
    if (!trimmed || runState === 'running') return;

    setRunState('running');
    setSteps([]);
    setFinalMsg('');

    try {
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });

      if (!tab?.id) {
        setRunState('error');
        setFinalMsg('No active tab found');
        return;
      }

      chrome.tabs.sendMessage(
        tab.id,
        { type: 'RUN_PAGE_AGENT', command: trimmed },
        (response) => {
          if (chrome.runtime.lastError) {
            setRunState('error');
            setFinalMsg(chrome.runtime.lastError.message ?? 'Extension messaging error');
            return;
          }

          if (response?.success) {
            setRunState('done');
            setFinalMsg(response.result ?? 'Done');
          } else {
            setRunState('error');
            setFinalMsg(response?.error ?? 'Agent failed');
          }

          // Merge any steps that came in the final response
          if (response?.steps?.length) {
            setSteps(response.steps);
          }
        }
      );
    } catch (err: any) {
      setRunState('error');
      setFinalMsg(err.message ?? 'Unexpected error');
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      runCommand();
    }
  };

  const reset = () => {
    setRunState('idle');
    setSteps([]);
    setFinalMsg('');
    setCommand('');
  };

  return (
    <div className="w-full min-h-screen bg-zinc-950 text-white flex flex-col p-4 gap-4">
      {/* Header */}
      <header className="flex items-center gap-2">
        <span className="text-emerald-400 text-lg">◉</span>
        <h1 className="text-lg font-bold tracking-tight">Local Page Agent</h1>
        <span className="ml-auto text-[10px] text-zinc-500 bg-zinc-900 px-2 py-0.5 rounded-full">
          qwen3:8b
        </span>
      </header>

      {/* Command input */}
      <textarea
        className="w-full bg-zinc-900 border border-zinc-800 rounded-xl p-3 text-sm resize-none focus:outline-none focus:ring-1 focus:ring-emerald-500 placeholder:text-zinc-600 min-h-20"
        placeholder={`e.g. "scroll down slowly"\n"click the first video"\n"search for lo-fi music"`}
        value={command}
        onChange={(e) => setCommand(e.target.value)}
        onKeyDown={handleKeyDown}
        disabled={runState === 'running'}
      />

      {/* Execute / Reset button */}
      {runState !== 'idle' ? (
        <button
          onClick={reset}
          className="w-full py-2.5 rounded-xl font-medium text-sm bg-zinc-800 hover:bg-zinc-700 transition-colors"
        >
          ↺ New command
        </button>
      ) : (
        <button
          onClick={runCommand}
          disabled={!command.trim()}
          className="w-full py-2.5 rounded-xl font-medium text-sm bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
        >
          Execute
        </button>
      )}

      {/* Live step log */}
      {steps.length > 0 && (
        <div
          ref={logRef}
          className="flex-1 bg-zinc-900 border border-zinc-800 rounded-xl p-3 overflow-y-auto max-h-80 divide-y divide-zinc-800/50"
        >
          {steps.map((s, i) => (
            <StepEntry key={i} step={s} />
          ))}

          {/* Spinner while running */}
          {runState === 'running' && (
            <div className="flex items-center gap-2 pt-2 text-xs text-zinc-500">
              <span className="animate-spin inline-block w-3 h-3 border-2 border-emerald-500 border-t-transparent rounded-full" />
              Working…
            </div>
          )}
        </div>
      )}

      {/* Final status */}
      {finalMsg && runState !== 'running' && (
        <div
          className={`text-sm text-center px-3 py-2 rounded-xl ${
            runState === 'done'
              ? 'bg-emerald-950 text-emerald-300 border border-emerald-800'
              : 'bg-red-950 text-red-300 border border-red-900'
          }`}
        >
          {runState === 'done' ? '✅ ' : '❌ '}
          {finalMsg}
        </div>
      )}

      {/* Ollama hint */}
      {runState === 'error' && finalMsg.includes('Ollama') && (
        <p className="text-xs text-zinc-500 text-center">
          Run{' '}
          <code className="bg-zinc-800 px-1 rounded text-zinc-300">ollama serve</code> in your
          terminal first.
        </p>
      )}
    </div>
  );
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <SidePanel />
  </React.StrictMode>
);