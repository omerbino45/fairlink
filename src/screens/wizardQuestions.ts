/** Step 3: the producer's own questions. The list starts empty; ready-made ones are added with one tap. */
import { CATEGORIES, OTHER_CATEGORY } from '../data/constants';
import { optionsOf, questionProblem, READY_QUESTIONS, uid } from '../domain/questions';
import { UserError } from '../lib/supabase';
import type { Question } from '../domain/types';
import { find, flag, html, on, type Html } from '../lib/html';
import { icon } from '../lib/icons';
import { dots } from '../lib/text';
import { actions, checkedOf, pillChecks } from '../ui/kit';
import { mountReorder } from '../ui/reorder';
import type { Step, Work } from './wizard';

const TYPES = [
  { id: 'text', label: 'טקסט' },
  { id: 'yesno', label: 'כן או לא' },
  { id: 'choice', label: 'בחירה מרשימה' },
] as const;

export function questionsStep({ fair, changed }: Work): Step {
  let open: string | null = null;
  /** "רק קטגוריות מסוימות" was chosen but nothing is marked yet. */
  let narrowing = false;

  const editor = (q: Question): Html => {
    const some = q.categories.length > 0 || narrowing;
    return html`
      <input class="field" data-q="text" maxlength="200" value="${q.text}" placeholder="השאלה שלך" aria-label="השאלה">
      <div class="seg" role="group" aria-label="סוג התשובה">${TYPES.map((t) => html`<button type="button" data-do="type" data-type="${t.id}" aria-pressed="${String(t.id === q.type)}">${t.label}</button>`)}</div>
      ${q.type === 'choice' && html`<label class="flex flex-col gap-1"><span class="hint">אפשרויות, אחת בכל שורה</span><textarea class="field" data-q="options" maxlength="600">${q.options.join('\n')}</textarea></label>`}
      <label class="flex items-center gap-3 min-h-[2.75rem]"><input type="checkbox" data-q="required" ${flag(q.required, 'checked')}><span class="strong">חובה לענות</span></label>
      <fieldset class="flex flex-col gap-1"><legend class="over">מי רואה את השאלה?</legend>
        <label class="flex items-center gap-3 min-h-[2.5rem]"><input type="radio" name="audience" value="all" ${flag(!some, 'checked')}>כל הדוכנים</label>
        <label class="flex items-center gap-3 min-h-[2.5rem]"><input type="radio" name="audience" value="some" ${flag(some, 'checked')}>רק קטגוריות מסוימות</label>
        ${some && html`<div class="pt-1">${pillChecks('question-categories', [...CATEGORIES, OTHER_CATEGORY], q.categories, 'קטגוריות')}</div>`}</fieldset>
      <div class="flex items-center justify-between"><button type="button" class="link link--danger small" data-do="remove">מחיקה</button><button type="button" class="btn btn--line btn--s" data-do="close">סיום</button></div>`;
  };
  const card = (q: Question, i: number): Html => html`
    <article class="card ${open === q.id && 'card--open'}" data-item="${i}">
      ${open === q.id
        ? html`<div class="flex flex-col gap-3 p-3" data-editor>${editor(q)}</div>`
        : html`<div class="flex items-center gap-1 p-2"><button type="button" class="icon-btn drag" data-grip aria-label="שינוי המקום של השאלה. אפשר גם עם החצים">${icon('grip')}</button>
            <button type="button" class="flex-1 min-w-0 text-start py-1" data-do="open" data-id="${q.id}"><span class="heading block">${q.text || 'שאלה בלי טקסט'}</span>
              <span class="small muted">${dots(TYPES.find((t) => t.id === q.type)!.label, q.required ? 'חובה' : 'רשות', q.categories.length ? q.categories.join(', ') : 'לכל הדוכנים')}</span>${questionProblem(q) && html`<span class="error-text block">${questionProblem(q)}</span>`}</button></div>`}
    </article>`;
  const body = (): Html => {
    const ready = READY_QUESTIONS.filter((r) => !fair.questions.some((q) => q.text.trim() === r.text));
    return html`<div class="flex flex-col gap-4" data-page>
      <p class="muted">הדוכן עונה על השאלות כשהוא מבקש להצטרף. שם, תמונות, אינסטגרם וקטגוריה מגיעים לבד מהפרופיל שלו.</p>
      <div class="flex flex-col gap-3" data-questions>${fair.questions.map(card)}</div>
      <button type="button" class="card card--dashed" data-do="own">+ שאלה משלי</button>
      ${ready.length > 0 && html`<section class="flex flex-col gap-2"><h2 class="heading">שאלות מוכנות</h2><div class="flex flex-wrap gap-2">${ready.map((r) => html`<button type="button" class="pill" data-do="ready" data-text="${r.text}">${icon('plus', 'icon icon--s')}${r.text}</button>`)}</div></section>`}</div>`;
  };

  const PICK = 'צריך לסמן לפחות קטגוריה אחת, או לבחור "כל הדוכנים".';
  /** "רק קטגוריות מסוימות" with nothing marked would quietly mean everybody. */
  const undecided = () => narrowing && !fair.questions.find((q) => q.id === open)?.categories.length;
  const settled = () => {
    if (undecided()) throw new UserError(PICK);
    narrowing = false;
  };

  return {
    problem: () => (undecided() ? PICK : ''),
    show: (root) => root.querySelector('[name=question-categories]'),
    body: body(),
    mount(root) {
      const host = find(root, '[data-page]').parentElement!;
      const now = () => fair.questions.find((q) => q.id === open)!;
      const wire = () =>
        mountReorder(find(root, '[data-questions]'), (order, focus) => {
          fair.questions = order.map((i) => fair.questions[i]!);
          changed();
          draw();
          if (focus !== null) find(root, `[data-item="${focus}"] [data-grip]`).focus();
          return find(root, '[data-questions]');
        });
      const draw = () => {
        find(root, '[data-page]').outerHTML = String(body());
        wire();
      };
      wire();
      const add = (q: Question, edit: boolean) => {
        settled();
        fair.questions = [...fair.questions, q];
        open = edit ? q.id : null;
        changed();
        draw();
        if (edit) find(root, '[data-q=text]').focus();
      };

      on(host, 'input', '[data-q]', (el) => {
        const input = el as HTMLInputElement;
        const key = el.dataset.q!;
        Object.assign(now(), { [key]: key === 'required' ? input.checked : key === 'options' ? optionsOf(input.value) : input.value });
        changed();
      });
      on(host, 'change', '[name=audience]', (el) => {
        narrowing = (el as HTMLInputElement).value === 'some';
        if (!narrowing) now().categories = [];
        changed();
        draw();
      });
      on(host, 'change', '[name=question-categories]', () => {
        now().categories = checkedOf(host, 'question-categories');
        changed();
      });
      actions(host, {
        own: () => add({ id: uid(), text: '', type: 'text', options: [], required: false, categories: [] }, true),
        ready: (el) => add({ id: uid(), ...READY_QUESTIONS.find((r) => r.text === el.dataset.text)!, required: false, categories: [] }, false),
        open(el) {
          settled();
          open = el.dataset.id!;
          draw();
        },
        close() {
          settled();
          open = null;
          draw();
        },
        type(el) {
          now().type = el.dataset.type as Question['type'];
          changed();
          draw();
        },
        remove() {
          fair.questions = fair.questions.filter((q) => q.id !== open);
          narrowing = false;
          open = null;
          changed();
          draw();
        },
      });
    },
  };
}
