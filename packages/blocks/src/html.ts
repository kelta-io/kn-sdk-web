/**
 * An inert HTML reader for rich text (spec p2/05 D10): a string tokenizer, never the browser's
 * parser. `DOMParser.parseFromString`, `innerHTML` and `<template>` are Trusted Types sinks the
 * shell's `default` policy refuses, and a rich-text value is stored as sent (any HTML), so it is
 * read here as data: tags become a tree, entities are decoded, scripts, styles and comments are
 * dropped. Nothing it returns is ever inserted as HTML.
 */

export interface HtmlElement {
  readonly kind: 'element';
  /** Lowercase tag name. */
  readonly tag: string;
  readonly attributes: Readonly<Record<string, string>>;
  readonly children: HtmlNode[];
}

export interface HtmlText {
  readonly kind: 'text';
  readonly text: string;
}

export type HtmlNode = HtmlElement | HtmlText;

/** Elements without content. */
const VOID = new Set([
  'area',
  'base',
  'br',
  'col',
  'embed',
  'hr',
  'img',
  'input',
  'link',
  'meta',
  'param',
  'source',
  'track',
  'wbr',
]);

/** Elements whose content is not markup; it is dropped with them. */
const RAW = new Set(['script', 'style', 'textarea', 'title', 'noscript', 'iframe', 'template', 'xmp', 'noembed']);

const NAMED: Readonly<Record<string, string>> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
};

/** Decodes the named entities above and numeric references; any other `&…;` stays as written. */
export function decodeEntities(text: string): string {
  return text.replace(/&(#[0-9]{1,7}|#[xX][0-9a-fA-F]{1,6}|[a-zA-Z]+);/g, (whole, name: string) => {
    if (name.startsWith('#')) {
      const code = name[1] === 'x' || name[1] === 'X' ? Number.parseInt(name.slice(2), 16) : Number(name.slice(1));
      return code > 0 && code <= 0x10ffff && (code < 0xd800 || code > 0xdfff) ? String.fromCodePoint(code) : '�';
    }
    return NAMED[name.toLowerCase()] ?? whole;
  });
}

const TAG = /^<(\/?)([a-zA-Z][a-zA-Z0-9-]*)((?:[^>"']|"[^"]*"|'[^']*')*)>/;
const ATTRIBUTE = /([^\s"'<>/=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;

function attributesOf(source: string): Record<string, string> {
  const attributes: Record<string, string> = {};
  for (const match of source.matchAll(ATTRIBUTE)) {
    const name = (match[1] ?? '').toLowerCase();
    if (name !== '' && !Object.hasOwn(attributes, name)) {
      attributes[name] = decodeEntities(match[2] ?? match[3] ?? match[4] ?? '');
    }
  }
  return attributes;
}

/** Reads HTML into a tree. Unclosed elements close at the end; a stray closing tag is ignored. */
export function parseHtml(html: string): HtmlNode[] {
  const root: HtmlNode[] = [];
  const stack: HtmlElement[] = [];
  const children = (): HtmlNode[] => stack[stack.length - 1]?.children ?? root;
  let text = '';
  const flush = (): void => {
    if (text !== '') {
      children().push({ kind: 'text', text: decodeEntities(text) });
      text = '';
    }
  };
  let at = 0;
  while (at < html.length) {
    const open = html.indexOf('<', at);
    if (open === -1) {
      text += html.slice(at);
      break;
    }
    text += html.slice(at, open);
    const rest = html.slice(open);
    if (rest.startsWith('<!--')) {
      const end = html.indexOf('-->', open + 4);
      at = end === -1 ? html.length : end + 3;
      continue;
    }
    if (rest.startsWith('<!') || rest.startsWith('<?')) {
      const end = html.indexOf('>', open);
      at = end === -1 ? html.length : end + 1;
      continue;
    }
    const tag = TAG.exec(rest);
    if (tag === null) {
      // A `<` that starts no tag is text.
      text += '<';
      at = open + 1;
      continue;
    }
    flush();
    at = open + tag[0].length;
    const name = (tag[2] ?? '').toLowerCase();
    if (tag[1] === '/') {
      const index = stack.map((element) => element.tag).lastIndexOf(name);
      if (index !== -1) {
        stack.length = index;
      }
      continue;
    }
    if (RAW.has(name)) {
      const close = html.toLowerCase().indexOf(`</${name}`, at);
      const end = close === -1 ? -1 : html.indexOf('>', close);
      at = end === -1 ? html.length : end + 1;
      continue;
    }
    const element: HtmlElement = { kind: 'element', tag: name, attributes: attributesOf(tag[3] ?? ''), children: [] };
    children().push(element);
    if (!VOID.has(name) && !(tag[3] ?? '').trimEnd().endsWith('/')) {
      stack.push(element);
    }
  }
  flush();
  return root;
}

/** Elements that start a new line in the text of a value. */
const BLOCK = new Set([
  'address',
  'article',
  'aside',
  'blockquote',
  'div',
  'dl',
  'dt',
  'dd',
  'figure',
  'footer',
  'h1',
  'h2',
  'h3',
  'h4',
  'h5',
  'h6',
  'header',
  'hr',
  'li',
  'ol',
  'p',
  'pre',
  'section',
  'table',
  'tr',
  'ul',
]);

/**
 * A rich-text value's text without markup (spec p2/05 R17, D10): runs of white space become one
 * space, a block or a `<br>` starts a new line, blank lines collapse.
 */
export function htmlText(html: string): string {
  let out = '';
  const walk = (nodes: readonly HtmlNode[]): void => {
    for (const node of nodes) {
      if (node.kind === 'text') {
        // HTML white space only: a no-break space stays.
        out += node.text.replace(/[ \t\n\r\f]+/g, ' ');
      } else if (node.tag === 'br') {
        out += '\n';
      } else {
        const block = BLOCK.has(node.tag);
        if (block) {
          out += '\n';
        }
        walk(node.children);
        if (block) {
          out += '\n';
        }
      }
    }
  };
  walk(parseHtml(html));
  return out
    .split('\n')
    .map((line) => line.replace(/^ +| +$/g, ''))
    .join('\n')
    .replace(/\n{2,}/g, '\n')
    .replace(/^\n+|\n+$/g, '');
}

/** The elements the editor imports; any other element is replaced by its content. */
const EDITABLE = new Set([
  'a',
  'b',
  'blockquote',
  'br',
  'code',
  'del',
  'em',
  'h1',
  'h2',
  'h3',
  'h4',
  'h5',
  'h6',
  'i',
  'li',
  'ol',
  'p',
  's',
  'span',
  'strike',
  'strong',
  'sub',
  'sup',
  'u',
  'ul',
]);

const LINK_PROTOCOLS = new Set(['http:', 'https:', 'mailto:', 'tel:']);

/** A link target the editor keeps: an absolute `http(s)`, `mailto` or `tel` URL. */
export function safeHref(value: string): string | null {
  try {
    const url = new URL(value.trim());
    return LINK_PROTOCOLS.has(url.protocol) ? url.href : null;
  } catch {
    return null;
  }
}

/**
 * A detached document holding `html` as elements built one by one (`createElement`,
 * `createTextNode`; no HTML sink), for the editor's import. Only the editable elements are kept,
 * and of the attributes only a safe `href` on a link.
 */
export function htmlDocument(html: string): Document {
  const doc = document.implementation.createHTMLDocument('');
  const append = (parent: Node, nodes: readonly HtmlNode[]): void => {
    for (const node of nodes) {
      if (node.kind === 'text') {
        parent.appendChild(doc.createTextNode(node.text));
      } else if (EDITABLE.has(node.tag)) {
        const element = doc.createElement(node.tag);
        const href = node.tag === 'a' ? safeHref(node.attributes.href ?? '') : null;
        if (href !== null) {
          element.setAttribute('href', href);
        }
        parent.appendChild(element);
        append(element, node.children);
      } else if (
        BLOCK.has(node.tag) &&
        !node.children.some((child) => child.kind === 'element' && BLOCK.has(child.tag))
      ) {
        // A block of text (`div`, `section`, …) is a paragraph; one holding blocks is unwrapped.
        const paragraph = doc.createElement('p');
        parent.appendChild(paragraph);
        append(paragraph, node.children);
      } else {
        append(parent, node.children);
      }
    }
  };
  append(doc.body, parseHtml(html));
  return doc;
}
