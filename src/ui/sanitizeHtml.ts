// SPDX-License-Identifier: AGPL-3.0-only
/**
 * @module src/ui/sanitizeHtml.ts — Zero-dependency inline HTML allowlist sanitizer and plain-text HTML escaper for lesson callouts.
 * @scope Owns `ALLOWED_INLINE_TAGS`, `STRIP_CONTENT_TAGS`, `escapeHtmlText`, and `sanitizeInlineHtml`.
 * @anti-scope Must never import DOM APIs or external libraries; must never emit attributes, non-allowlisted tags, or embedded/rawtext content.
 * @invariants
 * - WHEN `sanitizeInlineHtml(input)` processes untrusted HTML, THE ui/sanitizeHtml module SHALL allow only `b`, `strong`, `i`, `em`, `code`, `sub`, `sup`, and `br` with zero attributes, strip embedded/rawtext tag content, comments, declarations, and processing instructions, drop non-allowlisted tags while preserving safe plain text, escape bare non-tag `<` as `&lt;`, close unclosed allowlisted tags in LIFO order at EOF, and iterate `sanitizePass` up to 4 passes to a fixed point.
 * - WHEN `escapeHtmlText(input)` escapes plain text, THE ui/sanitizeHtml module SHALL replace `&` with `&amp;`, `<` with `&lt;`, `>` with `&gt;`, `"` with `&quot;`, and `'` with `&#39;`.
 * @see ../../tests/ui/sec1-resilience.test.ts
 */

export const ALLOWED_INLINE_TAGS: ReadonlySet<string> = new Set([
  'b',
  'strong',
  'i',
  'em',
  'code',
  'sub',
  'sup',
  'br',
]);

export const STRIP_CONTENT_TAGS: ReadonlySet<string> = new Set([
  'script',
  'style',
  'iframe',
  'object',
  'embed',
  'svg',
  'math',
  'noscript',
  'template',
]);

const VOID_STRIP_TAGS: ReadonlySet<string> = new Set(['embed']);
const RAWTEXT_STRIP_TAGS: ReadonlySet<string> = new Set(['script', 'style']);

function isAsciiAlpha(ch: string | undefined): boolean {
  if (!ch) return false;
  return (ch >= 'A' && ch <= 'Z') || (ch >= 'a' && ch <= 'z');
}

function isTagNameChar(ch: string | undefined): boolean {
  if (!ch) return false;
  return isAsciiAlpha(ch) || (ch >= '0' && ch <= '9') || ch === ':' || ch === '-';
}

/**
 * Escapes HTML-significant characters in plain text.
 */
export function escapeHtmlText(input: string): string {
  return String(input ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function sanitizePass(input: string): string {
  const src = input.replace(/\0/g, '');
  const openStack: string[] = [];
  const skipStack: string[] = [];
  let out = '';
  let i = 0;
  const len = src.length;

  while (i < len) {
    const lt = src.indexOf('<', i);
    if (lt === -1) {
      if (skipStack.length === 0) {
        out += src.slice(i);
      }
      break;
    }
    if (lt > i && skipStack.length === 0) {
      out += src.slice(i, lt);
    }

    if (src.startsWith('<!--', lt)) {
      const end = src.indexOf('-->', lt + 4);
      i = end === -1 ? len : end + 3;
      continue;
    }

    const next = src[lt + 1];
    if (next === '!' || next === '?') {
      const end = src.indexOf('>', lt + 2);
      i = end === -1 ? len : end + 1;
      continue;
    }

    const isClose = next === '/';
    const nameStart = isClose ? lt + 2 : lt + 1;
    if (!isAsciiAlpha(src[nameStart])) {
      if (skipStack.length === 0) {
        out += '&lt;';
      }
      i = lt + 1;
      continue;
    }

    let nameEnd = nameStart + 1;
    while (nameEnd < len && isTagNameChar(src[nameEnd])) {
      nameEnd++;
    }
    const tagName = src.slice(nameStart, nameEnd).toLowerCase();

    let pos = nameEnd;
    let quote: string | null = null;
    let gt = -1;
    let malformedLt = -1;
    while (pos < len) {
      const ch = src[pos];
      if (quote) {
        if (ch === quote) quote = null;
        pos++;
        continue;
      }
      if (ch === '"' || ch === "'") {
        quote = ch;
        pos++;
        continue;
      }
      if (ch === '<') {
        malformedLt = pos;
        break;
      }
      if (ch === '>') {
        gt = pos;
        break;
      }
      pos++;
    }

    if (malformedLt !== -1) {
      i = malformedLt;
      continue;
    }
    if (gt === -1) {
      break;
    }

    const rawInside = src.slice(nameEnd, gt);
    void rawInside;
    i = gt + 1;
    const kind: 'open' | 'close' = isClose ? 'close' : 'open';

    if (skipStack.length > 0) {
      const top = skipStack[skipStack.length - 1];
      if (RAWTEXT_STRIP_TAGS.has(top)) {
        if (kind === 'close' && tagName === top) {
          skipStack.pop();
        }
        continue;
      }
      if (kind === 'close') {
        if (tagName === top) {
          skipStack.pop();
        }
        continue;
      }
      if (STRIP_CONTENT_TAGS.has(tagName) && !VOID_STRIP_TAGS.has(tagName)) {
        skipStack.push(tagName);
      }
      continue;
    }

    if (kind === 'open') {
      if (STRIP_CONTENT_TAGS.has(tagName)) {
        if (!VOID_STRIP_TAGS.has(tagName)) {
          skipStack.push(tagName);
        }
        continue;
      }
      if (ALLOWED_INLINE_TAGS.has(tagName)) {
        if (tagName === 'br') {
          out += '<br>';
          continue;
        }
        openStack.push(tagName);
        out += `<${tagName}>`;
      }
      continue;
    }

    if (!ALLOWED_INLINE_TAGS.has(tagName) || tagName === 'br') {
      continue;
    }
    const stackIdx = openStack.lastIndexOf(tagName);
    if (stackIdx === -1) {
      continue;
    }
    while (openStack.length > stackIdx) {
      const closed = openStack.pop()!;
      out += `</${closed}>`;
    }
  }

  while (openStack.length > 0) {
    const closed = openStack.pop()!;
    out += `</${closed}>`;
  }

  return out;
}

/**
 * Sanitizes inline lesson callout HTML to the strict zero-attribute inline allowlist.
 * Iterates up to 4 passes until fixed-point equality; never throws on malformed input.
 */
export function sanitizeInlineHtml(input: string): string {
  let current = typeof input === 'string' ? input : String(input ?? '');
  for (let pass = 0; pass < 4; pass++) {
    const next = sanitizePass(current);
    if (next === current) {
      return next;
    }
    current = next;
  }
  return current;
}
