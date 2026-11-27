/** Dart source helpers for generated files. */

export const HEADER = (source: string): string =>
  [
    '// GENERATED CODE - DO NOT MODIFY BY HAND.',
    `// Source: ${source}`,
    '// Regenerate with `pnpm codegen` (CI runs `pnpm codegen:check`).',
    '// coverage:ignore-file',
    '// ignore_for_file: type=lint',
    '',
  ].join('\n');

/** Single-quoted Dart string literal with `$`, `\` and quote escaping. */
export function dartString(value: string): string {
  const escaped = value
    .replace(/\\/g, '\\\\')
    .replace(/'/g, "\\'")
    .replace(/\$/g, '\\$')
    .replace(/\n/g, '\\n')
    .replace(/\r/g, '\\r');
  return `'${escaped}'`;
}

/** `tables.status.awaiting_payment` → `tablesStatusAwaitingPayment`. */
export function camelIdentifier(path: string): string {
  const parts = path.split(/[._-]+/).filter(Boolean);
  const id = parts
    .map((p, i) =>
      i === 0 ? p.charAt(0).toLowerCase() + p.slice(1) : p.charAt(0).toUpperCase() + p.slice(1),
    )
    .join('');
  if (!/^[a-zA-Z][a-zA-Z0-9]*$/.test(id))
    throw new Error(`Cannot derive Dart identifier from "${path}"`);
  return id;
}

/** `#0F766E` → `Color(0xFF0F766E)`. */
export function dartColor(hex: string): string {
  if (!/^#[0-9A-Fa-f]{6}$/.test(hex)) throw new Error(`Invalid colour ${hex}`);
  return `Color(0xFF${hex.slice(1).toUpperCase()})`;
}

export function uniqueIdentifiers(paths: readonly string[]): Map<string, string> {
  const out = new Map<string, string>();
  const seen = new Map<string, string>();
  for (const path of paths) {
    const id = camelIdentifier(path);
    const clash = seen.get(id);
    if (clash) throw new Error(`Identifier clash: "${path}" and "${clash}" both map to ${id}`);
    seen.set(id, path);
    out.set(path, id);
  }
  return out;
}
