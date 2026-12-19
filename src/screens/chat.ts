import { getParticipation, markNoticesRead, markRead, messages, myParticipations, participationsOf, sendMessage } from '../api/participations';
import { myFairs } from '../api/fairs';
import { actAs, role, session } from '../api/session';
import { eventText, previewText } from '../domain/events';
import { fairIsLive, statusOf } from '../domain/participations';
import type { InboxRow, Message, Participation, Role } from '../domain/types';
import { ago, clock, shortDay, today } from '../lib/dates';
import { find, flag, html, linkify, type Html } from '../lib/html';
import { icon, logo } from '../lib/icons';
import { fromMemoryNow, orLater } from '../lib/memory';
import { whatsappLink } from '../lib/whatsapp';
import { inboxRows, onLive, refreshInbox, unreadIn } from '../live';
import { go, Redirect, type Params, type Screen } from '../nav';
import { avatar, badge, empty, run, status } from '../ui/kit';
import { fitAboveKeyboard } from '../ui/keyboard';
import { followStates, travel } from '../ui/motion';
import { followLive } from './myFairs';

const otherSide = (p: Participation, side: Role) => (side === 'stall' ? p.fair.producer : p.stall);

/* ---------- all conversations ---------- */
function chatRow(row: InboxRow, p: Participation, side: Role): Html {
  const who = otherSide(p, side);
  return html`<a class="row" href="/chat/${p.id}">${avatar(who)}
    <span class="flex-1 min-w-0"><span class="flex justify-between gap-2"><span class="heading truncate">${who.name}</span><span class="tiny muted shrink-0">${ago(row.createdAt)}</span></span>
      <span class="small muted block truncate">${p.fair.title}</span><span class="block truncate ${row.unread ? 'strong' : 'muted'}">${previewText(row, side)}</span></span>${badge(row.unread)}</a>`;
}

/** What is left of a conversation after the other side deleted its account. The producer's leads to the fair. */
function noticeRow(row: InboxRow, side: Role): Html {
  const { name, fair = '', fairId, date } = row.data;
  const inside = html`${avatar({ name: name ?? fair, logo: '' })}
    <span class="flex-1 min-w-0"><span class="flex justify-between gap-2"><span class="heading truncate">${name ?? fair}</span><span class="tiny muted shrink-0">${ago(row.createdAt)}</span></span>
      <span class="small muted block truncate">${name ? fair : date && shortDay(date)}</span><span class="block ${row.unread ? 'strong' : 'muted'}">${eventText(row, side)}</span></span>${badge(row.unread)}`;
  return fairId ? html`<a class="row" href="/manage/${fairId}">${inside}</a>` : html`<div class="row">${inside}</div>`;
}

export async function chats(): Promise<Screen> {
  const side = role();
  const [all] = await Promise.all([side === 'stall' ? myParticipations() : myFairs().then((fairs) => participationsOf(fairs.map((f) => f.id))), refreshInbox()]);
  const rows = inboxRows().flatMap((row): Html[] => {
    if (row.participationId === null) return [noticeRow(row, side)];
    const p = all.find((x) => x.id === row.participationId);
    return p ? [chatRow(row, p, side)] : [];
  });
  const news = inboxRows().some((row) => row.participationId === null && row.unread);
  return {
    title: 'הודעות',
    tab: 'chats',
    body: html`<h1 class="title-l pt-2 pb-1">הודעות</h1>
      ${rows.length ? html`<div class="rows">${rows}</div>` : empty(side === 'stall' ? 'שיחה נפתחת כששולחים בקשה ליריד.' : 'שיחה נפתחת כשדוכן מבקש להצטרף, או כשמזמינים אותו.', undefined, 'no-messages')}`,
    mount() {
      // There is nothing more to open, so seeing it here is reading it
      if (news && document.visibilityState === 'visible') markNoticesRead(side).then(refreshInbox).catch(console.error);
      return followLive();
    },
  };
}

/* ---------- one conversation ---------- */
const lastId = (list: readonly Message[]): number => list.at(-1)?.id ?? 0;

/** Messages after `seen` have just arrived. */
function thread(list: readonly Message[], side: Role, seen = Infinity): Html {
  let day = '';
  return html`${list.map((m) => {
    const arrived = m.id > seen && 'is-fresh';
    const d = today(new Date(m.createdAt));
    const label = d === day ? '' : d === today() ? 'היום' : shortDay(d);
    day = d;
    const warn = ['fair_changed', 'fair_cancelled', 'cancelled'].includes(m.kind);
    return html`${label && html`<p class="msg-event">${label}</p>`}
      ${m.kind === 'text'
        ? html`<div class="msg ${m.side === side && 'msg--mine'} ${arrived}">${linkify(m.body)}<span class="tiny muted block nums">${clock(m.createdAt)}</span></div>`
        : html`<p class="msg-event ${warn && 'msg-event--warn'} ${arrived}">${eventText(m, side)}</p>`}`;
  })}`;
}

/** Half-written messages, so moving to another screen and back does not lose them. */
const drafts = new Map<number, string>();

/** Who this is with, where it stands, and WhatsApp once the phones are open. */
function chatHead(p: Participation, side: Role): Html {
  const who = otherSide(p, side);
  const phone = who.contact?.whatsapp;
  return html`<header class="chat-head" data-head><a class="back" href="/chats" data-back aria-label="חזרה">${icon('chevronRight', 'icon icon--l')}</a>${avatar(who)}
    <div class="flex-1 min-w-0"><h1 class="heading truncate">${who.name}</h1><p class="small muted flex"><span class="truncate">${p.fair.title}</span><span class="shrink-0">, ${status(statusOf(p, side), p.id)}</span></p></div>
    ${phone && html`<a class="icon-btn" href="${whatsappLink(phone, `היי, בקשר ל${p.fair.title}`)}" target="_blank" rel="noopener noreferrer" aria-label="וואטסאפ">${logo('whatsapp')}</a>`}
    <a class="link-in" href="${side === 'stall' ? `/fair/${p.fairId}` : `/request/${p.id}`}">${side === 'stall' ? 'ליריד' : 'לבקשה'}</a></header>`;
}
const phoneHint = (p: Participation, side: Role): Html =>
  html`<p class="msg-event pt-4" data-hint ${flag(!!otherSide(p, side).contact?.whatsapp || p.status !== 'pending' || !fairIsLive(p.fair), 'hidden')}>הטלפון ופרטי התשלום ייחשפו אחרי אישור</p>`;

/** Opening a conversation also marks it as read and takes its side, so before it is opened only this is read. */
export const readChat = ({ id }: Params): Promise<unknown> => Promise.all([getParticipation(Number(id)), messages(Number(id))]);

export async function chat({ id }: Params): Promise<Screen> {
  const pid = Number(id);
  const kept = fromMemoryNow();
  const [p, known] = await Promise.all([getParticipation(pid), orLater(messages(pid), [])]);
  if (!p) throw new Redirect('/chats');
  const side: Role = p.stallId === session().stall?.id ? 'stall' : 'producer';
  if (side !== role()) actAs(side);
  let list = known;
  const read = () => markRead(pid).then(refreshInbox).catch(console.error);
  return {
    title: otherSide(p, side).name,
    fresh: true,
    fills: true,
    body: html`
      ${chatHead(p, side)}
      <div class="from-end" data-scroll><div><div class="flex flex-col gap-3 pt-4" data-thread aria-live="polite">${thread(list, side)}
      </div>
      ${phoneHint(p, side)}</div></div>`,
    bar: html`<form class="flex items-end gap-2" data-form><textarea class="field chat-box" name="body" rows="1" maxlength="2000" placeholder="הודעה" aria-label="הודעה">${drafts.get(pid) ?? ''}</textarea><button class="btn btn--main btn--square" aria-label="שליחה">${icon('send')}</button></form>`,
    mount(root) {
      const box = find<HTMLTextAreaElement>(root, 'textarea');
      const form = find<HTMLFormElement>(root, '[data-form]');
      const view = find(root, '[data-scroll]'); // it is counted from its end: 0 is the last message, and the older ones are below zero
      /** Draws the conversation with `next`; at the end of it, the older messages make room smoothly. */
      const show = (next: Message[], follow: boolean) => {
        const box = find(root, '[data-thread]');
        const [before, seen] = [box.offsetHeight, view.scrollTop];
        box.innerHTML = String(thread(next, side, list.length ? lastId(list) : Infinity)); // the history does not "arrive"
        list = next;
        const grown = box.offsetHeight - before;
        if (!follow) return void (view.scrollTop = seen - grown); // whoever reads older messages keeps reading them
        view.scrollTop = 0;
        if (view.scrollHeight > view.clientHeight) travel(box, 0, grown);
      };
      /** Written and not stored yet. They go one after the other, so a quick second message needs no second tap. */
      const waiting: string[] = [];
      form.addEventListener('submit', (e) => {
        e.preventDefault();
        const body = box.value.trim();
        if (!body) return;
        waiting.push(body);
        write(''); // free for the next message at once
        box.focus();
        void run(form.querySelector('button'), async () => {
          try {
            for (; waiting.length; waiting.shift()) {
              const sent = await sendMessage(pid, waiting[0]!);
              if (!list.some((m) => m.id === sent.id)) show([...list, sent], true);
            }
            messages(pid).catch(() => {}); // so the conversation opens with it next time
          } catch (error) {
            write([...waiting.splice(0), box.value].filter(Boolean).join('\n')); // what was not sent comes back
            throw error;
          }
        });
      });
      const write = (text: string) => {
        box.value = text;
        keep();
      };
      const keep = () => (box.value ? drafts.set(pid, box.value) : drafts.delete(pid));
      box.addEventListener('input', keep);
      box.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && matchMedia('(pointer: fine)').matches) {
          e.preventDefault();
          form.requestSubmit();
        }
      });
      const news = async () => {
        const fresh = await messages(pid).catch(() => list);
        if (!root.isConnected) return;
        if (!fresh.length) return void go('/chats', true); // the other side deleted its account; the list says so
        if (lastId(fresh) > lastId(list)) {
          const news = fresh.filter((m) => m.id > lastId(list));
          show(fresh, view.scrollTop > -160);
          // An approval or a payment also changes the top of the screen. Only that part is drawn again: somebody may be typing
          if (news.some((m) => m.kind !== 'text')) {
            const now = await getParticipation(pid).catch(() => null);
            if (!root.isConnected) return;
            if (now) {
              const settle = followStates(root);
              find(root, '[data-head]').outerHTML = String(chatHead(now, side));
              find(root, '[data-hint]').outerHTML = String(phoneHint(now, side));
              settle();
            }
          }
        }
        if (document.visibilityState === 'visible' && unreadIn(pid)) await read();
      };
      void read();
      if (kept) void news();
      const [stopNews, stopFitting] = [onLive(news), fitAboveKeyboard(root)];
      return () => (stopNews(), stopFitting());
    },
  };
}
