/** Keeps the look replaceable: everything outside src/theme/ only uses class names that the theme defines. */
import { describe, expect, it } from 'vitest';

const read = (found: Record<string, unknown>) => Object.entries(found).map(([path, text]) => ({ path, text: text as string }));
const code = read(import.meta.glob(['../**/*.ts', '!../**/*.test.ts'], { query: '?raw', import: 'default', eager: true }));
const styles = read(import.meta.glob('./*.css', { query: '?raw', import: 'default', eager: true }));
const css = styles.find((f) => f.path.includes('components'))!.text;
const motion = styles.find((f) => f.path.includes('motion'))!.text;
const tokens = styles.find((f) => f.path.includes('tokens'))!.text;

describe('theme', () => {
  it('finds the files to check', () => {
    expect(code.length).toBeGreaterThan(30);
    expect(css.length).toBeGreaterThan(1000);
  });
  it('is the only place with raw colours, fonts and shadows', () => {
    const logos = /GOOGLE = html`.*`;|WHATSAPP_ICON = raw\([\s\S]*?\);/g; // other companies' logos keep their own colours
    for (const { path, text } of code) {
      const found = text.replace(logos, '').match(/#[0-9a-f]{3,8}\b(?=["'; ])|rgba?\(|hsla?\(|font-family|box-shadow/gi);
      expect(found, path).toBeNull();
    }
  });
  it('defines every variable it uses', () => {
    const used = new Set([...(css + motion + tokens).matchAll(/var\((--[\w-]+)/g)].map((m) => m[1]!));
    const missing = [...used].filter((name) => !new RegExp(`${name}\\s*:`).test(css + tokens));
    expect(missing).toEqual([]);
  });
  it('keeps every movement in motion.css', () => {
    expect(css.match(/transition|animation|@keyframes/g)).toBeNull();
    expect(motion).not.toMatch(/transition:\s*all|ease-in\b|scale\(0\)/);
    for (const { path, text } of code) expect(text.match(/cubic-bezier|duration: \d/g), path).toBeNull();
  });
  it('defines every component class the screens use', () => {
    const component = /\b(?:btn|card|chip|pill|avatar|photo|cover|msg|map|notice|link|icon|field|seg|page|sheet|type|steps|gallery)(?:--?[a-z]+)+\b/g;
    for (const { path, text } of code)
      for (const [list] of text.matchAll(/class="[^"]*"/g))
        for (const [name] of list.replace(/\$\{[^}]*\}/g, ' ').matchAll(component)) expect(css, `${name} in ${path}`).toContain(`.${name}`);
  });
});
