const LOG_PREFIX = "logseq-bible-ref";

export function logInfo(message: string, data?: unknown): void {
  if (data !== undefined) {
    console.log(`[${LOG_PREFIX}] ${message}`, data);
  } else {
    console.log(`[${LOG_PREFIX}] ${message}`);
  }
}
