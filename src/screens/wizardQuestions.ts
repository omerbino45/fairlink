/** Step 3: the producer's own questions. The list starts empty; ready-made ones are added with one tap. */
import { CATEGORIES, OTHER_CATEGORY } from '../data/constants';
import { optionsOf, questionProblem, READY_QUESTIONS, uid } from '../domain/questions';
import { UserError } from '../lib/supabase';
import type { Question } from '../domain/types';
import { find, flag, html, on, type Html } from '../lib/html';
import { icon } from '../lib/icons';
import { listed } from '../lib/text';
import { mountCategories } from '../ui/categoryPicker';
import { actions } from '../ui/kit';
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
      <label class="flex flex-col gap-1.5"><span class="label">השאלה</span><input class="field" data-q="text" maxlength="200" value="${q.text}"></label>
      <div class="flex flex-col gap-1.5"><p class="label">סוג התשובה</p><div class="cells cells--three" role="group" aria-label="סוג התשובה">${TYPES.map((t) => html`<button type="button" data-do="type" data-type="${t.id}" aria-pressed="${String(t.id === q.type)}">${t.label}</button>`)}</div></div>
      ${q.type === 'choice' && html`<label class="flex flex-col gap-1.5"><span class="label">אפשרויות <span class="hint">אחת בכל שורה</span></span><textarea class="field" data-q="options" maxlength="600">${q.options.join('\n')}</textarea></label>`}
      <label class="check"><input type="checkbox" data-q="required" ${flag(q.required, 'checked')}>חובה לענות</label>
      <fieldset class="flex flex-col"><legend class="label">מי רואה את השאלה?</legend>
        <label class="check"><input type="radio" name="audience" value="all" ${flag(!some, 'checked')}>כל הדוכנים</label>
        <label class="check"><input type="radio" name="audience" value="some" ${flag(some, 'checked')}>רק קטגוריות מסוימות</label>
        ${some && html`<div class="pt-1.5" data-audience></div>`}</fieldset>
      <div class="flex items-center justify-between"><button type="button" class="link link--danger" data-do="remove">מחיקה</button><button type="button" class="btn px-6" data-do="close">סיום</button></div>`;
  };
  const row = (q: Question, i: number): Html => html`
    <article data-item="${i}">
      ${open === q.id
        ? html`<div class="open-row flex flex-col gap-3.5 pt-4" data-editor>${editor(q)}</div>`
        : html`<div class="flex items-center gap-1 py-1.5"><button type="button" class="icon-btn drag -ms-3" data-grip aria-label="שינוי המקום של השאלה. אפשר גם עם החצים">${icon('grip')}</button>
            <button type="button" class="flex-1 min-w-0 text-start py-1 flex items-center gap-2" data-do="open" data-id="${q.id}"><span class="flex-1 min-w-0"><span class="heading block">${q.text || 'שאלה בלי טקסט'}</span>
              <span class="small muted">${listed(TYPES.find((t) => t.id === q.type)!.label, q.required ? 'חובה' : 'רשות', q.categories.length ? q.categories.join(', ') : 'לכל הדוכנים')}</span>${questionProblem(q) && html`<span class="error-text block">${questionProblem(q)}</span>`}</span><span class="muted">${icon('chevronLeft')}</span></button></div>`}
    </article>`;
  const body = (): Html => {
    const ready = READY_QUESTIONS.filter((r) => !fair.questions.some((q) => q.text.trim() === r.text));
    return html`<div class="flex flex-col gap-4" data-page>
      <div class="rows" data-questions>${fair.questions.map(row)}</div>
      <button type="button" class="btn" data-do="own">שאלה משלי</button>
      ${ready.length > 0 && html`<section class="pt-2"><h2 class="title-s">שאלות מוכנות</h2><div class="rows">${ready.map((r) => html`<button type="button" class="row justify-between" data-do="ready" data-text="${r.text}"><span>${r.text}</span><span class="link min-h-0">הוספה</span></button>`)}</div></section>`}</div>`;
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
        const audience = root.querySelector<HTMLElement>('[data-audience]');
        if (!audience) return;
        mountCategories(audience, {
          title: 'מי רואה את השאלה?', back: 'שאלות לדוכן', name: 'question-categories', options: [...CATEGORIES, OTHER_CATEGORY],
          now: () => ({ categories: now().categories, other: '' }),
          onChange({ categories }) {
            now().categories = categories;
            changed();
          },
        });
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
