/**
 * agent.ts — Core browser automation agent
 *
 * Architecture:
 *  - LLM calls  → go through background.ts (avoids content-script CORS)
 *  - DOM access → stays here in the content script context
 *
 * Loop: observe → think (LLM) → act → repeat until "done" or maxSteps
 */

export interface AgentStep {
  type: 'thinking' | 'action' | 'result' | 'error' | 'done';
  message: string;
}

export type StepCallback = (step: AgentStep) => void;

// ─── DOM Observation ─────────────────────────────────────────────────────────

export function getPageSnapshot(): string {
  const url = window.location.href;
  const title = document.title;

  // Collect the most relevant interactive elements
  const selectors = 'a, button, input, textarea, select, [role="button"], [role="link"], [role="tab"]';
  const els = Array.from(document.querySelectorAll<HTMLElement>(selectors))
    .filter((el) => {
      const rect = el.getBoundingClientRect();
      return rect.width > 0 && rect.height > 0; // only visible elements
    })
    .slice(0, 40);

  const elementList = els
    .map((el, i) => {
      const tag = el.tagName.toLowerCase();
      const text =
        (el as HTMLInputElement).value?.trim() ||
        el.getAttribute('aria-label')?.trim() ||
        el.getAttribute('placeholder')?.trim() ||
        el.innerText?.trim().slice(0, 80) ||
        el.getAttribute('title')?.trim() ||
        '';
      const type = el.getAttribute('type') || '';
      const typeStr = type ? ` type="${type}"` : '';
      return `[${i}] <${tag}${typeStr}> "${text}"`;
    })
    .join('\n');

  // Current scroll position
  const scrollY = Math.round(window.scrollY);
  const maxScroll = Math.round(document.body.scrollHeight - window.innerHeight);

  return [
    `URL: ${url}`,
    `Title: ${title}`,
    `Scroll: ${scrollY}/${maxScroll}px`,
    ``,
    `Interactive elements:`,
    elementList || '(none found)',
  ].join('\n');
}

// ─── Action Execution ─────────────────────────────────────────────────────────

export interface Action {
  type: 'scroll' | 'click' | 'type' | 'press_enter' | 'navigate' | 'wait' | 'done';
  params: Record<string, any>;
}

function sleep(ms: number) {
  return new Promise((r) => setTimeout(r, ms));
}

export async function executeAction(action: Action): Promise<string> {
  const selectors = 'a, button, input, textarea, select, [role="button"], [role="link"], [role="tab"]';
  const visibleEls = Array.from(document.querySelectorAll<HTMLElement>(selectors)).filter((el) => {
    const rect = el.getBoundingClientRect();
    return rect.width > 0 && rect.height > 0;
  });

  switch (action.type) {
    case 'scroll': {
      const amount = Number(action.params.amount ?? 400);
      window.scrollBy({ top: amount, behavior: 'smooth' });
      await sleep(800);
      return `Scrolled ${amount > 0 ? 'down' : 'up'} by ${Math.abs(amount)}px`;
    }

    case 'click': {
      const idx = Number(action.params.index);
      const el = visibleEls[idx];
      if (!el) return `No element at index ${idx}`;
      el.focus();
      el.click();
      await sleep(1200);
      return `Clicked [${idx}] "${el.innerText?.trim().slice(0, 60) || el.tagName}"`;
    }

    case 'type': {
      // Find by index or CSS selector
      let el: HTMLInputElement | null = null;
      if (action.params.index !== undefined) {
        el = visibleEls[Number(action.params.index)] as HTMLInputElement;
      } else if (action.params.selector) {
        el = document.querySelector<HTMLInputElement>(action.params.selector);
      }
      if (!el) return 'Input element not found';
      el.focus();
      el.value = String(action.params.text ?? '');
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
      await sleep(400);
      return `Typed "${action.params.text}" into element`;
    }

    case 'press_enter': {
      const el =
        action.params.index !== undefined
          ? visibleEls[Number(action.params.index)]
          : (document.activeElement as HTMLElement);
      if (!el) return 'No element focused';
      el.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
      el.dispatchEvent(new KeyboardEvent('keyup', { key: 'Enter', bubbles: true }));
      // Try submitting parent form too
      const form = el.closest('form');
      if (form) form.requestSubmit?.();
      await sleep(1200);
      return 'Pressed Enter';
    }

    case 'navigate': {
      const url = String(action.params.url ?? '');
      if (!url) return 'No URL provided';
      window.location.href = url;
      await sleep(2000);
      return `Navigated to ${url}`;
    }

    case 'wait': {
      const ms = Number(action.params.ms ?? 1000);
      await sleep(Math.min(ms, 5000));
      return `Waited ${ms}ms`;
    }

    case 'done':
      return String(action.params.message ?? 'Task completed successfully');

    default:
      return `Unknown action type: ${(action as any).type}`;
  }
}

// ─── LLM Call (via background proxy) ─────────────────────────────────────────

const SYSTEM_PROMPT = `You are a browser automation agent. Observe the page and execute one action at a time to complete the user's command.

Available actions (respond ONLY with valid JSON, no markdown, no explanation):

Scroll:       {"type":"scroll","params":{"amount":400}}          // positive = down, negative = up
Click:        {"type":"click","params":{"index":N}}              // N from the element list
Type:         {"type":"type","params":{"index":N,"text":"..."}}} // type into input element N
Press Enter:  {"type":"press_enter","params":{"index":N}}        // press Enter on element N
Navigate:     {"type":"navigate","params":{"url":"https://..."}} // go to a URL
Wait:         {"type":"wait","params":{"ms":1000}}               // pause
Done:         {"type":"done","params":{"message":"summary"}}     // task complete

Rules:
- Use "done" when the task is fully complete or cannot be completed.
- Think step-by-step: look at the page context, decide the minimal next action.
- Respond ONLY with a single JSON object. No other text.`;

async function callLLM(messages: { role: string; content: string }[]): Promise<string> {
  return new Promise((resolve, reject) => {
    chrome.runtime.sendMessage(
      {
        type: 'OLLAMA_CHAT',
        payload: {
          model: 'qwen3:8b',
          messages,
          temperature: 0.2, // low temp for deterministic tool-use
          stream: false,
        },
      },
      (response) => {
        if (chrome.runtime.lastError) {
          return reject(new Error(chrome.runtime.lastError.message));
        }
        if (!response?.success) {
          return reject(new Error(response?.error ?? 'LLM call failed'));
        }
        const content: string = response.data?.choices?.[0]?.message?.content ?? '';
        resolve(content.trim());
      }
    );
  });
}

// ─── Main Agent Loop ──────────────────────────────────────────────────────────

export async function runAgent(command: string, onStep: StepCallback): Promise<string> {
  const MAX_STEPS = 8;

  const messages: { role: string; content: string }[] = [
    { role: 'system', content: SYSTEM_PROMPT },
    {
      role: 'user',
      content: `Command: ${command}\n\nCurrent page:\n${getPageSnapshot()}`,
    },
  ];

  for (let step = 0; step < MAX_STEPS; step++) {
    onStep({ type: 'thinking', message: `Step ${step + 1}: asking LLM…` });

    let raw: string;
    try {
      raw = await callLLM(messages);
    } catch (err: any) {
      onStep({ type: 'error', message: err.message });
      return err.message;
    }

    onStep({ type: 'thinking', message: `LLM → ${raw.slice(0, 120)}` });

    // Parse JSON action (strip any accidental markdown fences)
    let action: Action;
    try {
      const jsonStr = raw.match(/\{[\s\S]*\}/)?.[0] ?? raw;
      action = JSON.parse(jsonStr);
    } catch {
      onStep({ type: 'error', message: `Could not parse LLM response: ${raw}` });
      return `Parse error: ${raw}`;
    }

    onStep({ type: 'action', message: `${action.type}: ${JSON.stringify(action.params)}` });

    const result = await executeAction(action);

    onStep({ type: 'result', message: result });

    if (action.type === 'done') {
      onStep({ type: 'done', message: result });
      return result;
    }

    // Feed result back for next iteration
    messages.push({ role: 'assistant', content: raw });
    messages.push({
      role: 'user',
      content: `Result: ${result}\n\nUpdated page:\n${getPageSnapshot()}`,
    });
  }

  const msg = `Reached max steps (${MAX_STEPS}) without completing task`;
  onStep({ type: 'done', message: msg });
  return msg;
}