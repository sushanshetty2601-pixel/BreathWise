/**
 * Sanitizes untrusted user text before embedding inside LLM prompts to mitigate
 * prompt-injection and XML-tag breakout attempts.
 *
 * @param input - Raw user question string.
 * @returns Neutralized single-paragraph string safe for `<user_question>` delimiters.
 */
export function sanitizePromptInput(input: string): string {
  return input
    .replace(/[\u0000-\u001F\u007F]/g, " ")
    .replace(/[<>]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 600);
}
