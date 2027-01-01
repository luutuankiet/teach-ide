// Links from a chat to a file. The address is untrusted: it can only name a path and lines.
import path from 'node:path';

export interface FileLink { path: string; line?: number; endLine?: number }

const lineOf = (text: string | null) => (text && /^[1-9]\d{0,7}$/.test(text) ? Number(text) : undefined);

export function parseQuery(query: string): FileLink | null {
  const params = new URLSearchParams(query);
  const file = params.get('path');
  if (!file || file.includes('\0') || !path.isAbsolute(file)) return null;
  return { path: path.normalize(file), line: lineOf(params.get('line')), endLine: lineOf(params.get('endLine')) };
}

/** The query of an address of ours, or null. */
function queryOf(address: string, base: string): string | null {
  const ours = base.slice(base.indexOf('://')); // a chat can hold links made by another editor, such as VSCodium
  const [scheme] = /^[a-z][a-z0-9+.-]*(?=:\/\/)/i.exec(address) ?? [''];
  return scheme && address.startsWith(`${ours}?`, scheme.length) ? address.slice(scheme.length + ours.length + 1) : null;
}

/** The file a clicked address asks for, or null when it is not one of ours. */
export function parseLink(address: string, base: string): FileLink | null {
  const query = queryOf(address, base);
  return query === null ? null : parseQuery(query);
}

/** The exercise folder a clicked address asks for. Whether it is an exercise is for `exerciseOfLink` to say. */
export function parseExerciseLink(address: string, base: string): string | null {
  const query = queryOf(address, base.replace(/\/open$/, '/exercise'));
  return query === null ? null : parseQuery(query)?.path ?? null;
}

/** The same for an address the system opened. The editor has already decoded the query, so a name with & or % in it is taken as it is. */
export function parseDecoded(query: string): FileLink | null {
  const m = /^path=(.*?)(?:&line=(\d+))?(?:&endLine=(\d+))?$/s.exec(query);
  if (!m || !path.isAbsolute(m[1]) || m[1].includes('\0')) return null;
  return { path: path.normalize(m[1]), line: lineOf(m[2] ?? null), endLine: lineOf(m[3] ?? null) };
}

/** The exercise folder of an address the system opened: everything after `path=` is the folder. */
export function parseDecodedExercise(query: string): string | null {
  const dir = query.startsWith('path=') ? query.slice('path='.length) : '';
  return path.isAbsolute(dir) && !dir.includes('\0') ? path.normalize(dir) : null;
}
