/** The producer's own questions: who is asked, what is filled in ahead, and the summary of the answers. */
import { OTHER_CATEGORY } from '../data/constants';
import type { Answer, Question, Stall } from './types';

export const uid = (): string => Math.random().toString(36).slice(2, 10);

/** Ready-made questions the producer can add with one tap. None of them is added by itself. */
export const READY_QUESTIONS: readonly Omit<Question, 'id' | 'required' | 'categories'>[] = [
  { text: 'מה תמכרו ביריד?', type: 'text', options: [] },
  { text: 'צריכים חשמל?', type: 'yesno', options: [] },
  { text: 'צריכים שולחן?', type: 'yesno', options: [] },
  { text: 'יש לכם תא מדידה?', type: 'yesno', options: [] },
  { text: 'מגיעים עם רכב?', type: 'yesno', options: [] },
  { text: 'יש לכם ביטוח?', type: 'yesno', options: [] },
  { text: 'יש לכם תעודת כשרות?', type: 'yesno', options: [] },
];

/** The same rule as app.question_applies in the database. */
export function applies(q: Question, stall: Pick<Stall, 'categories' | 'categoryOther'>): boolean {
  return (
    q.categories.length === 0 ||
    q.categories.some((c) => stall.categories.includes(c) || (c === OTHER_CATEGORY && stall.categoryOther.trim() !== ''))
  );
}

/** What this stall answered last time to a question with the same words, if it still fits. */
export function earlierAnswer(q: Question, earlier: readonly Answer[]): string {
  const value = earlier.find((a) => a.question.trim() === q.text.trim() && a.value.trim())?.value ?? '';
  if (q.type === 'yesno') return value === 'כן' || value === 'לא' ? value : '';
  if (q.type === 'choice') return q.options.includes(value) ? value : '';
  return value;
}

export interface SummaryLine {
  question: string;
  counts: { value: string; n: number }[];
}

/** "צריכים חשמל? כן 12 · לא 3". Free text is not counted. */
export function summarize(questions: readonly Question[], answers: readonly (readonly Answer[])[]): SummaryLine[] {
  return questions
    .filter((q) => q.type !== 'text')
    .map((q) => {
      const values = q.type === 'yesno' ? ['כן', 'לא'] : q.options;
      return {
        question: q.text,
        counts: values
          .map((value) => ({ value, n: answers.filter((list) => list.some((a) => a.id === q.id && a.value === value)).length }))
          .filter((c) => c.n > 0),
      };
    })
    .filter((line) => line.counts.length > 0);
}

/** One option per line, without empty lines and repetitions. */
export const optionsOf = (text: string): string[] => [...new Set(text.split('\n').map((o) => o.trim()).filter(Boolean))];

/** A question is ready when it has words, and a choice question has at least two options. */
export const questionProblem = (q: Question): string =>
  !q.text.trim() ? 'חסר טקסט לשאלה' : q.type === 'choice' && q.options.length < 2 ? 'צריך לפחות שתי אפשרויות שונות' : '';
