import { describe, expect, it } from 'vitest';
import { decodeEntities, htmlDocument, htmlText, parseHtml, safeHref } from './html.ts';

describe('html', () => {
  it('reads tags, attributes and entities as data', () => {
    expect(parseHtml('<p class="a" data-x=\'1\' hidden>x &lt;b&gt; &#65;&#x42;</p>')).toEqual([
      {
        kind: 'element',
        tag: 'p',
        attributes: { class: 'a', 'data-x': '1', hidden: '' },
        children: [{ kind: 'text', text: 'x <b> AB' }],
      },
    ]);
    expect(decodeEntities('&unknown; &#0; &amp;')).toBe('&unknown; � &');
  });

  it('drops scripts, styles and comments, and keeps a stray < as text', () => {
    expect(htmlText('<script>alert(1)</script><style>p{}</style><!-- c -->1 < 2 <TEXTAREA>x</textarea>')).toBe('1 < 2');
    expect(htmlText('<p>unclosed <b>bold')).toBe('unclosed bold');
    expect(htmlText('a</div>b<br/>c')).toBe('ab\nc');
  });

  it('keeps only safe links', () => {
    expect(safeHref('https://example.com/a')).toBe('https://example.com/a');
    expect(safeHref('mailto:someone@example.com')).toBe('mailto:someone@example.com');
    expect(safeHref('javascript:alert(1)')).toBeNull();
    expect(safeHref('/relative')).toBeNull();
  });

  it('builds the editor document from editable elements only', () => {
    const doc = htmlDocument(
      '<div><p>A <a href="javascript:alert(1)" onclick="x()">b</a> <a href="https://example.com/">c</a></p></div><section>d</section><img src=x onerror=alert(1)><font>e</font>',
    );
    expect(doc.body.querySelector('img, div, font, [onclick]')).toBeNull();
    const links = doc.body.querySelectorAll('a');
    expect(links[0]?.hasAttribute('href')).toBe(false);
    expect(links[1]?.getAttribute('href')).toBe('https://example.com/');
    expect([...doc.body.querySelectorAll('p')].map((p) => p.textContent)).toEqual(['A b c', 'd']);
    expect(doc.body.textContent).toBe('A b cde');
  });
});
