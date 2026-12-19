import type { GroupId } from '../domain/participations';

/** What the producer looks at in a fair's list of stalls. '' is whoever waits for them, or everybody. Kept apart so "הירידים שלי" can open a group. */
export const chosen = { fair: 0, group: '' as GroupId | 'all' | '', category: '' };
export const look = (fair: number, group: typeof chosen.group = ''): void => void Object.assign(chosen, { fair, group, category: '' });
