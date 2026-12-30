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

/** The file a clicked address asks for, or null when it is not one of ours. */
export function parseLink(address: string, base: string): FileLink | null {
  return address.startsWith(`${base}?`) ? parseQuery(address.slice(base.length + 1)) : null;
}
