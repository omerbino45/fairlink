import { describe, expect, it } from 'vitest';
import { flag, html, linkify, webLink } from './html';

describe('html', () => {
  it('escapes values, keeps nested templates and joins lists', () => {
    expect(String(html`<a title="${'"x"'}">${'<img onerror=1>'}</a>`)).toBe('<a title="&quot;x&quot;">&lt;img onerror=1&gt;</a>');
    expect(String(html`<ul>${['a', '<b>'].map((x) => html`<li>${x}</li>`)}</ul>`)).toBe('<ul><li>a</li><li>&lt;b&gt;</li></ul>');
  });
  it('drops null, undefined and booleans but keeps 0', () => {
    expect(String(html`${null}${undefined}${false}${true}${0}`)).toBe('0');
    expect(String(html`<input ${flag(true, 'checked')} ${flag(false, 'disabled')}>`)).toBe('<input checked >');
  });
});

describe('links', () => {
  it('links only web addresses inside text', () => {
    const out = String(linkify('שלמו כאן https://pay.example.com/a?b=1&c=2 <script>'));
    expect(out).toContain('href="https://pay.example.com/a?b=1&amp;c=2"');
    expect(out).toContain('&lt;script&gt;');
    expect(String(linkify('javascript:alert(1)'))).toBe('javascript:alert(1)');
  });
  it('leaves the punctuation around a link outside it', () => {
    const href = (text: string) => /href="([^"]*)"/.exec(String(linkify(text)))?.[1];
    expect(href('לשלם ב-https://example.com/pay.')).toBe('https://example.com/pay');
    expect(href('(https://example.com/a),')).toBe('https://example.com/a');
    expect(href('https://example.com/a?b=1!')).toBe('https://example.com/a?b=1');
  });
  it('accepts web links only', () => {
    expect(webLink('example.com/form')).toBe('https://example.com/form');
    expect(webLink('javascript:alert(1)')).toBe('');
    expect(webLink('סתם טקסט')).toBe('');
  });
});
