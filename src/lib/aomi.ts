/**
 * Ask Aomi configuration for PairShield.
 *
 * Guest chat is the default: leave the VITE_AOMI_* variables empty and the
 * widget talks to https://aomi.chat as aomi/main with no API key. A wallet
 * is requested only when a turn needs a signature.
 */

export type AomiTicket = {
  marketTitle: string;
  stance: 'YES' | 'NO';
  perpSymbol: string;
  perpDirection: 'LONG' | 'SHORT';
  hedgeRatioPct: number;
};

export type AomiPrompt = {
  id: string;
  label: string;
  text: string;
};

const AGENT_ID = /^[a-z0-9][a-z0-9._-]*\/[a-z0-9][a-z0-9._-]*$/;

function readEnv(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

/** Load the chat bundle before the panel opens. */
export function preloadAomiChat() {
  void import('../components/AomiChat');
}

export function aomiEnv() {
  const baseUrl = readEnv(import.meta.env.VITE_AOMI_BASE_URL);
  const agent = readEnv(import.meta.env.VITE_AOMI_AGENT);
  const apiKey = readEnv(import.meta.env.VITE_AOMI_API_KEY);
  const rpcUrl = readEnv(import.meta.env.VITE_RPC_URL) || 'https://api.devnet.solana.com';
  return {
    /** Omitted so the widget uses https://aomi.chat. */
    baseUrl: baseUrl || undefined,
    /** Omitted, or ignored when malformed, so the widget uses aomi/main. */
    agent: agent && AGENT_ID.test(agent) ? agent : undefined,
    /** Omitted in public guest mode. A set value is a public browser key. */
    apiKey: apiKey || undefined,
    rpcUrl,
  };
}

export function aomiPrompts(ticket?: AomiTicket): AomiPrompt[] {
  const hedge = ticket
    ? `Draft a hedge plan for this PairShield ticket on Solana devnet only: market "${ticket.marketTitle}", stance ${ticket.stance}, Phoenix ${ticket.perpDirection} ${ticket.perpSymbol}, with ${ticket.hedgeRatioPct}% of capital as perp margin. Explain both legs in plain language and what should be simulated before anyone signs. Do not broadcast a transaction.`
    : 'Draft a sample PairShield hedge on Solana devnet only: a YES position on a prediction market paired with a short Phoenix perpetual. Explain both legs in plain language and what should be simulated before anyone signs. Do not broadcast a transaction.';

  return [
    {
      id: 'hedge',
      label: 'How a paired hedge works',
      text: 'Explain in plain language how PairShield pairs a prediction-market YES and NO set on pm-AMM with a Phoenix perpetual hedge, on Solana devnet. Do not prepare a transaction.',
    },
    {
      id: 'balance',
      label: 'Check devnet SOL balance',
      text: 'Check the SOL balance of my connected wallet on Solana devnet (cluster solana:devnet). If no wallet is connected, say so and tell me to connect Phantom or Solflare on devnet. Do not send or sign a transaction.',
    },
    {
      id: 'transfer',
      label: 'Simulate a devnet transfer',
      text: 'On Solana devnet only, prepare and simulate a transfer of 0.001 SOL from my connected wallet back to the same address. Show the simulation result and stop before signing. Do not use mainnet and do not broadcast.',
    },
    {
      id: 'plan',
      label: 'Plan this hedge',
      text: hedge,
    },
    {
      id: 'checklist',
      label: 'Devnet checklist',
      text: 'Give me a short checklist for using PairShield on Solana devnet: connect Phantom or Solflare, fund with devnet SOL, pick a market, preview liquidation and payoff, then sign. Keep it under eight steps. Do not send a transaction.',
    },
  ];
}

/**
 * The widget's welcome suggestions are fixed Ethereum prompts, and AomiWidget
 * children sit outside the chat runtime. Typing into the composer and clicking
 * Send uses the same handlers as a person. The composer ignores text until it
 * is editing, so the write happens once, then again on the next frame.
 */
export async function sendAomiPrompt(root: ParentNode, text: string): Promise<boolean> {
  const input = root.querySelector<HTMLElement>('[data-testid="aomi-composer-input"]');
  if (!input || input.getAttribute('contenteditable') === 'false') return false;
  const form = input.closest('form');
  if (!form) return false;

  const write = () => {
    input.focus();
    input.replaceChildren(document.createTextNode(text));
    input.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertText', data: text }));
  };

  write();
  await new Promise((resolve) => window.requestAnimationFrame(() => resolve(undefined)));
  write();
  await new Promise((resolve) => window.setTimeout(resolve, 40));

  if (!(input.textContent ?? '').includes(text.slice(0, 24))) return false;

  const send = form.querySelector<HTMLButtonElement>('[data-testid="aomi-send"]');
  if (send && !send.disabled) send.click();
  else form.requestSubmit();

  await new Promise((resolve) => window.setTimeout(resolve, 80));
  const posted = Boolean(root.querySelector('[data-testid="aomi-user-message"]'));
  const cleared = !(input.textContent ?? '').includes(text.slice(0, 24));
  return posted || cleared;
}
