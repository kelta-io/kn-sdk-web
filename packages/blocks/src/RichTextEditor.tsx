/**
 * The `rich_text` control (spec p2/05 → UI contract): a Lexical editor that reads and writes
 * HTML. Loaded on demand (`FieldControl` imports it lazily), so pages without rich text never
 * fetch Lexical.
 *
 * Trusted Types (spec p1/11, p2/05 D10): the value is read by the inert reader in `html.ts` into
 * a detached document built element by element, then imported with `$generateNodesFromDOM`; a
 * paste with HTML goes the same way, so Lexical's own clipboard import (a `DOMParser` behind a
 * policy named `lexical`, refused by the shell's CSP) never runs. Writing uses
 * `$generateHtmlFromNodes`, which only reads `innerHTML`.
 */

import { cn, type FieldAria, Icon, useT } from '@kn/ui';
import { $insertGeneratedNodes } from '@lexical/clipboard';
import { createEmptyHistoryState, registerHistory } from '@lexical/history';
import { $generateHtmlFromNodes, $generateNodesFromDOM } from '@lexical/html';
import { LinkNode } from '@lexical/link';
import {
  INSERT_ORDERED_LIST_COMMAND,
  INSERT_UNORDERED_LIST_COMMAND,
  ListItemNode,
  ListNode,
  registerList,
} from '@lexical/list';
import { HeadingNode, QuoteNode, registerRichText } from '@lexical/rich-text';
import { mergeRegister } from '@lexical/utils';
import {
  $createParagraphNode,
  $getRoot,
  $getSelection,
  $isElementNode,
  $isRangeSelection,
  COMMAND_PRIORITY_HIGH,
  createEditor,
  type EditorThemeClasses,
  FORMAT_TEXT_COMMAND,
  type LexicalEditor,
  type LexicalNode,
  PASTE_COMMAND,
  type ParagraphNode,
  type TextFormatType,
} from 'lexical';
import { type FocusEvent, type ReactNode, useEffect, useRef, useState } from 'react';
import { htmlDocument } from './html.ts';

/** Tag of the editor's own imports: they are not edits. */
const IMPORT = 'kn-import';

/**
 * Classes only where the editor needs them to show a format (underline and strikethrough are
 * spans): they are written into the HTML. Everything else is styled by element below.
 */
const THEME: EditorThemeClasses = {
  text: {
    underline: 'underline',
    strikethrough: 'line-through',
    underlineStrikethrough: '[text-decoration-line:underline_line-through]',
  },
};

/** The editor's look, by element, so the stored HTML carries no classes for it. */
const CONTENT = [
  '[&_h1]:font-semibold [&_h1]:text-2xl [&_h2]:font-semibold [&_h2]:text-xl [&_h3]:font-semibold [&_h3]:text-lg',
  '[&_h4]:font-semibold [&_h5]:font-semibold [&_h6]:font-semibold',
  '[&_ul]:list-disc [&_ul]:pl-6 [&_ol]:list-decimal [&_ol]:pl-6',
  '[&_blockquote]:border-border [&_blockquote]:border-l-2 [&_blockquote]:pl-3 [&_blockquote]:text-muted-fg',
  '[&_a]:text-primary [&_a]:underline [&_code]:font-mono [&_p]:min-h-5',
].join(' ');

/** Puts `html` in the editor, replacing its content (inline nodes at the top go in paragraphs). */
function $importHtml(editor: LexicalEditor, html: string): void {
  const root = $getRoot();
  root.clear();
  let paragraph: ParagraphNode | null = null;
  for (const node of $generateNodesFromDOM(editor, htmlDocument(html))) {
    if ($isElementNode(node) && !node.isInline()) {
      root.append(node);
      paragraph = null;
    } else {
      if (paragraph === null) {
        paragraph = $createParagraphNode();
        root.append(paragraph);
      }
      paragraph.append(node);
    }
  }
  if (root.isEmpty()) {
    root.append($createParagraphNode());
  }
}

/** The editor's HTML, or the empty string when it holds no text. */
function $exportHtml(editor: LexicalEditor): string {
  return $getRoot().getTextContent().trim() === '' ? '' : $generateHtmlFromNodes(editor, null);
}

function $pasteHtml(editor: LexicalEditor, nodes: LexicalNode[]): boolean {
  const selection = $getSelection();
  if (selection === null) {
    return false;
  }
  $insertGeneratedNodes(editor, nodes, selection);
  return true;
}

export interface RichTextEditorProps {
  readonly aria: FieldAria;
  /** HTML. */
  readonly value: string;
  readonly onChange: (html: string) => void;
  readonly onBlur: (() => void) | undefined;
  readonly disabled: boolean;
  readonly testId: string;
}

const FORMATS: ReadonlyArray<{ readonly format: TextFormatType; readonly icon: string; readonly label: string }> = [
  { format: 'bold', icon: 'bold', label: 'blocks.richText.bold' },
  { format: 'italic', icon: 'italic', label: 'blocks.richText.italic' },
  { format: 'underline', icon: 'underline', label: 'blocks.richText.underline' },
];

/**
 * Keyboard: the editor is a multi-line text box (Ctrl/Cmd+B, I, U format; Ctrl/Cmd+Z undoes);
 * Tab leaves it. The toolbar's buttons toggle bold, italic and underline (`aria-pressed`) and
 * insert lists. ARIA: `role="textbox"`, `aria-multiline`, named by the field's label.
 */
export function RichTextEditor({ aria, value, onChange, onBlur, disabled, testId }: RichTextEditorProps): ReactNode {
  const t = useT();
  const root = useRef<HTMLDivElement>(null);
  const [editor] = useState(() =>
    createEditor({
      namespace: 'kn-rich-text',
      theme: THEME,
      nodes: [HeadingNode, QuoteNode, ListNode, ListItemNode, LinkNode],
      onError: (error) => console.error(error),
    }),
  );
  const [formats, setFormats] = useState<ReadonlySet<TextFormatType>>(new Set());
  /** The HTML the editor last held: a value equal to it is the editor's own echo. */
  const current = useRef<string | null>(null);
  const changed = useRef(onChange);
  changed.current = onChange;

  useEffect(() => {
    editor.setRootElement(root.current);
    const stop = mergeRegister(
      registerRichText(editor),
      registerList(editor),
      registerHistory(editor, createEmptyHistoryState(), 300),
      editor.registerCommand(
        PASTE_COMMAND,
        (event) => {
          const html = 'clipboardData' in event ? event.clipboardData?.getData('text/html') : undefined;
          if (html === undefined || html === '') {
            return false;
          }
          event.preventDefault();
          return $pasteHtml(editor, $generateNodesFromDOM(editor, htmlDocument(html)));
        },
        COMMAND_PRIORITY_HIGH,
      ),
      editor.registerUpdateListener(({ editorState, dirtyElements, dirtyLeaves, tags }) => {
        editorState.read(() => {
          const selection = $getSelection();
          setFormats(
            new Set(
              $isRangeSelection(selection) ? FORMATS.map((f) => f.format).filter((f) => selection.hasFormat(f)) : [],
            ),
          );
          if (dirtyElements.size === 0 && dirtyLeaves.size === 0) {
            return;
          }
          const html = $exportHtml(editor);
          if (html === current.current) {
            return;
          }
          current.current = html;
          if (!tags.has(IMPORT)) {
            changed.current(html);
          }
        });
      }),
    );
    return () => {
      stop();
      editor.setRootElement(null);
    };
  }, [editor]);

  useEffect(() => {
    if (value === current.current) {
      return;
    }
    current.current = value;
    editor.update(() => $importHtml(editor, value), { tag: IMPORT });
  }, [editor, value]);

  useEffect(() => {
    editor.setEditable(!disabled);
  }, [editor, disabled]);

  function leave(event: FocusEvent<HTMLElement>): void {
    if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
      onBlur?.();
    }
  }

  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: blur from the editor or its toolbar, reported once focus leaves both
    <div
      onBlur={leave}
      className={cn(
        'flex flex-col rounded-md border border-border bg-surface focus-within:outline-2 focus-within:outline-ring',
        disabled && 'opacity-50',
      )}
    >
      <div
        role="toolbar"
        aria-label={t('blocks.richText.toolbar')}
        aria-controls={aria.id}
        className="flex gap-1 border-border border-b p-1"
      >
        {FORMATS.map(({ format, icon, label }) => (
          <button
            key={format}
            type="button"
            aria-label={t(label)}
            aria-pressed={formats.has(format)}
            disabled={disabled}
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => editor.dispatchCommand(FORMAT_TEXT_COMMAND, format)}
            className="inline-flex size-8 items-center justify-center rounded text-fg hover:bg-accent focus-visible:outline-2 focus-visible:outline-ring disabled:opacity-50 aria-pressed:bg-accent"
          >
            <Icon name={icon} className="size-4" />
          </button>
        ))}
        <button
          type="button"
          aria-label={t('blocks.richText.bulletList')}
          disabled={disabled}
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => editor.dispatchCommand(INSERT_UNORDERED_LIST_COMMAND, undefined)}
          className="inline-flex size-8 items-center justify-center rounded text-fg hover:bg-accent focus-visible:outline-2 focus-visible:outline-ring disabled:opacity-50"
        >
          <Icon name="list" className="size-4" />
        </button>
        <button
          type="button"
          aria-label={t('blocks.richText.numberedList')}
          disabled={disabled}
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => editor.dispatchCommand(INSERT_ORDERED_LIST_COMMAND, undefined)}
          className="inline-flex size-8 items-center justify-center rounded text-fg hover:bg-accent focus-visible:outline-2 focus-visible:outline-ring disabled:opacity-50"
        >
          <Icon name="list-ordered" className="size-4" />
        </button>
      </div>
      {/* biome-ignore lint/a11y/useSemanticElements: Lexical's contenteditable root; a textarea cannot hold rich text */}
      {/* biome-ignore lint/a11y/useFocusableInteractive: Lexical makes the root contenteditable, which is focusable */}
      <div
        ref={root}
        id={aria.id}
        data-testid={testId}
        role="textbox"
        aria-multiline="true"
        aria-labelledby={`${aria.id}-label`}
        aria-describedby={aria['aria-describedby']}
        aria-invalid={aria['aria-invalid']}
        aria-required={aria['aria-required']}
        aria-disabled={disabled || undefined}
        // Lexical reads the attribute; it does not set it.
        contentEditable={!disabled}
        suppressContentEditableWarning
        className={cn('min-h-24 px-3 py-2 text-fg text-sm outline-none', CONTENT)}
      />
    </div>
  );
}
