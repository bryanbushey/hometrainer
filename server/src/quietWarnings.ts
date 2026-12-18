/**
 * node:sqlite prints an ExperimentalWarning on Node 22. Hide only that one so the
 * console stays readable. Must run before anything imports node:sqlite.
 */
const originalEmit = process.emitWarning.bind(process);
process.emitWarning = ((warning: string | Error, ...rest: unknown[]) => {
  const text = typeof warning === 'string' ? warning : warning.message;
  if (/SQLite is an experimental feature/i.test(text)) return;
  return (originalEmit as (...a: unknown[]) => void)(warning, ...rest);
}) as typeof process.emitWarning;

export {};
