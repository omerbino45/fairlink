import { getParticipation, markNoticesRead, markRead, messages, myParticipations, participationsOf, sendMessage } from '../api/participations';
import { myFairs } from '../api/fairs';
import { role, saveProfile, session } from '../api/session';
import { eventText, previewText } from '../domain/events';
import { fairIsLive, statusChip } from '../domain/participations';
import type { InboxRow, Message, Participation, Role } from '../domain/types';
import { ago, clock, shortDay, today } from '../lib/dates';
import { find, flag, html, linkify, type Html } from '../lib/html';
import { icon, WHATSAPP_ICON } from '../lib/icons';
import { whatsappLink } from '../lib/whatsapp';
import { inboxRows, onLive, refreshInbox, unreadIn } from '../live';
import { go, Redirect, type Params, type Screen } from '../nav';
import { avatar, badge, chip, empty, run } from '../ui/kit';
import { followStates, travel } from '../ui/motion';
import { followLive } from './myFairs';

const otherSide = (p: Participation, side: Role) => (side === 'stall' ? p.fair.producer : p.stall);

/* ---------- all conversations ---------- */
function chatRow(row: InboxRow, p: Participation, side: Role): Html {
  const who = otherSide(p, side);
  return html`<a class="row" href="/chat/${p.id}">${avatar(who, side === 'stall' ? 'avatar--producer' : '')}
    <span class="flex-1 min-w-0"><span class="flex justify-between gap-2"><span class="heading truncate">${who.name}</span><span class="tiny muted shrink-0">${ago(row.createdAt)}</span></span>
      <span class="tiny muted block truncate">${p.fair.title}</span><span class="small block truncate ${row.unread ? 'strong' : 'muted'}">${previewText(row, side)}</span></span>${badge(row.unread)}</a>`;
}

/** What is left of a conversation after the other side deleted its account. The producer's leads to the fair. */
function noticeRow(row: InboxRow, side: Role): Html {
  const { name, fair = '', fairId, date } = row.data;
  const inside = html`${avatar({ name: name ?? fair, logo: '' }, side === 'stall' ? 'avatar--producer' : '')}
    <span class="flex-1 min-w-0"><span class="flex justify-between gap-2"><span class="heading truncate">${name ?? fair}</span><span class="tiny muted shrink-0">${ago(row.createdAt)}</span></span>
      <span class="tiny muted block truncate">${name ? fair : date && shortDay(date)}</span><span class="small block ${row.unread ? 'strong' : 'muted'}">${eventText(row, side)}</span></span>${badge(row.unread)}`;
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
    body: html`<div class="flex flex-col gap-4"><h1 class="title">הודעות</h1>
      ${rows.length
        ? html`<div class="card rows">${rows}</div>`
        : empty(side === 'stall' ? 'שיחה עם מפיק נפתחת כששולחים בקשה ליריד.' : 'שיחה עם דוכן נפתחת כשהוא מבקש להצטרף, או כשמזמינים אותו.')}</div>`,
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
    return html`${label && html`<p class="tiny muted text-center">${label}</p>`}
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
  return html`<header class="chat-head flex items-center gap-3" data-head><a class="back" href="/chats" data-back aria-label="חזרה">${icon('chevronRight')}</a>${avatar(who, side === 'stall' ? 'avatar--producer' : '')}
    <a class="flex-1 min-w-0" href="${side === 'stall' ? `/fair/${p.fairId}` : `/request/${p.id}`}"><h1 class="heading truncate">${who.name}</h1><span class="tiny muted block truncate">${p.fair.title}</span></a>
    ${chip(statusChip(p, side), p.id)}
    ${phone && html`<a class="icon-btn icon-btn--box" href="${whatsappLink(phone, `היי, בקשר ל${p.fair.title}`)}" target="_blank" rel="noopener noreferrer" aria-label="וואטסאפ">${WHATSAPP_ICON}</a>`}</header>`;
}
const phoneHint = (p: Participation, side: Role): Html =>
  html`<p class="hint text-center pt-4" data-hint ${flag(!!otherSide(p, side).contact?.whatsapp || p.status !== 'pending' || !fairIsLive(p.fair), 'hidden')}>הטלפון ופרטי התשלום ייחשפו אחרי אישור</p>`;

export async function chat({ id }: Params): Promise<Screen> {
  const pid = Number(id);
  const p = await getParticipation(pid);
  if (!p) throw new Redirect('/chats');
  const side: Role = p.stallId === session().stall?.id ? 'stall' : 'producer';
  if (side !== role()) await saveProfile({ ...session().profile!, activeRole: side });
  let list = await messages(pid);
  await markRead(pid).then(refreshInbox).catch(console.error); // the conversation itself is already here
  return {
    title: otherSide(p, side).name,
    body: html`
      ${chatHead(p, side)}
      <div class="flex flex-col gap-3 pt-4" data-thread aria-live="polite">${thread(list, side)}
      </div>
      ${phoneHint(p, side)}`,
    bar: html`<form class="flex items-end gap-2" data-form><textarea class="field chat-box" name="body" rows="1" maxlength="2000" placeholder="הודעה…" aria-label="הודעה">${drafts.get(pid) ?? ''}</textarea><button class="btn btn--main" aria-label="שליחה">${icon('send')}</button></form>`,
    mount(root) {
      const box = find<HTMLTextAreaElement>(root, 'textarea');
      const form = find<HTMLFormElement>(root, '[data-form]');
      const toEnd = () => scrollTo(0, document.documentElement.scrollHeight);
      /** Draws the conversation with `next`; at the end of it, the older messages make room smoothly. */
      const show = (next: Message[], follow: boolean) => {
        const box = find(root, '[data-thread]');
        const before = scrollY;
        box.innerHTML = String(thread(next, side, lastId(list)));
        list = next;
        if (!follow) return;
        toEnd();
        travel(box, 0, scrollY - before);
      };
      requestAnimationFrame(toEnd);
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
      return onLive(async () => {
        const fresh = await messages(pid).catch(() => list);
        if (!root.isConnected) return;
        if (!fresh.length) return void go('/chats', true); // the other side deleted its account; the list says so
        if (lastId(fresh) > lastId(list)) {
          const news = fresh.filter((m) => m.id > lastId(list));
          show(fresh, innerHeight + scrollY > document.documentElement.scrollHeight - 160);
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
        if (document.visibilityState === 'visible' && unreadIn(pid)) await markRead(pid).then(refreshInbox).catch(console.error);
      });
    },
  };
}
