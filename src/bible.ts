/** Parsed arguments from `/bible arg1 arg2 arg3`. */
export interface BibleArgs {
  arg1: string;
  arg2: string;
  arg3: string;
}

const BIBLE_COMMAND_RE =
  /^\/bible(?:\s+(\S+))?(?:\s+(\S+))?(?:\s+(\S+))?/i;

/**
 * Parse `/bible [arg1] [arg2] [arg3]` from block text.
 * Returns null if the line does not start with `/bible`.
 */
export function parseBibleCommand(text: string): BibleArgs | null {
  const match = text.trim().match(BIBLE_COMMAND_RE);
  if (!match) return null;

  const [, arg1 = "", arg2 = "", arg3 = ""] = match;
  return { arg1, arg2, arg3 };
}

/** Whether all three reference parts are present. */
export function hasAllBibleArgs(args: BibleArgs): boolean {
  return Boolean(args.arg1 && args.arg2 && args.arg3);
}

/**
 * Dummy Bible lookup — replace with a real API (e.g. Bible gateway) later.
 */
export async function lookupBibleReference(args: BibleArgs): Promise<string> {
  void args;
  await new Promise((resolve) => setTimeout(resolve, 0));
  return "hello world";
}
