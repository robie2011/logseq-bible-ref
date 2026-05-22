import { BUILD_COMMIT_SUFFIX } from "./buildInfo";

const LOG_PREFIX = `logseq-bible-ref${BUILD_COMMIT_SUFFIX}`;

function logAt(
  level: "debug" | "info",
  message: string,
  data?: unknown,
): void {
  const line = `[${LOG_PREFIX}] ${message}`;
  if (level === "debug") {
    if (data !== undefined) console.debug(line, data);
    else console.debug(line);
    return;
  }
  if (data !== undefined) console.log(line, data);
  else console.log(line);
}

export function logDebug(message: string, data?: unknown): void {
  logAt("debug", message, data);
}

export function logInfo(message: string, data?: unknown): void {
  logAt("info", message, data);
}
