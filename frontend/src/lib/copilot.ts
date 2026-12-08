export interface OpenCopilotDetail {
  prompt: string;
}

export const OPEN_COPILOT_EVENT = 'uwai:open-copilot';

export function openCopilotWithPrompt(prompt: string): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(
    new CustomEvent<OpenCopilotDetail>(OPEN_COPILOT_EVENT, {
      detail: { prompt },
    })
  );
}
