// The pre-workout checklist. The screen fills with water as the items are ticked.
import { esc, map, tx, when } from '../html.js';
import { icon } from '../icons.js';
import { btn, tank } from './parts.js';

const LEVEL = { must: 'חובה' };

function countdown(ctx) {
  const m = ctx.list.at - ctx.nowMin;
  if (m > 90) {
    const h = Math.floor(m / 60);
    const r = m % 60;
    const hours = h === 1 ? 'שעה' : h === 2 ? 'שעתיים' : `${h} שעות`;
    return `עוד ${hours}${r >= 5 ? ` ו-${r} דק'` : ''}`;
  }
  if (m > 1) return `עוד ${m} דקות`;
  if (m >= -30) return 'עכשיו';
  return '';
}

export function prepView(ctx) {
  const { list, prep, checks, hot, hour } = ctx;
  if (!list) {
    return `<div class="view prep" data-key="v-prep"><header class="pr-h wrap"><button type="button" class="icon-btn" data-act="go" data-to="today" aria-label="חזרה">${icon('back')}</button></header>
      <main class="wrap stack pr-none"><section class="card day-card calm"><h2>אין אימון שמחכה היום</h2><p>הצ'קליסט יופיע כאן ביום האימון הבא.</p></section></main></div>`;
  }
  const p = prep.done / prep.total;
  const main = list.main;
  const left = prep.total - prep.done;
  return `<div class="view prep ${prep.ready ? 'full' : ''}" data-key="v-prep">
    ${tank(prep.ready ? 1 : p * 0.86, 'fix')}
    <header class="pr-h wrap"><button type="button" class="icon-btn" data-act="go" data-to="today" aria-label="חזרה">${icon('back')}</button>
      <button type="button" class="hot-btn" role="switch" aria-checked="${hot}" data-act="hot">${icon('sun')}<span>חם היום</span></button></header>
    <main class="wrap">
      <div class="pr-t" role="status"><h1>${prep.ready ? 'הכול מוכן' : tx(`לפני ${main.k === 'group' ? 'הכושר הקרבי' : main.t}`)}</h1>
        <p><button type="button" class="time-btn" data-act="sheet" data-name="hour">${icon('clock')}<span>${esc(hour)}</span>${icon('pencil', 'sm')}</button><span>${esc(countdown(ctx))}</span></p></div>
      <ol class="cl">${map(list.items, i => item(i, ctx))}</ol>
      ${when(prep.ready, () => `<p class="pr-after">בזמן האימון: כוס מים כל 15 עד 20 דקות, ולא יותר מליטר בשעה.${main.ultra && main.min >= 90 ? ' ולאכול משהו כל חצי שעה, מההתחלה.' : ''}</p>`)}
    </main>
    <footer class="pr-f"><div class="wrap">${prep.ready
      ? btn('יוצאים לאימון', main.k === 'group' ? 'off' : 'start', { cls: 'cta', data: { wk: main.wk, sk: main.key } })
      : `<button type="button" class="btn cta soft" data-act="sheet" data-name="missing"><span>${left === 1 ? 'נשאר סעיף אחד' : `נשארו ${left} סעיפים`}</span></button>`}</div></footer></div>`;
}

function item(i, { checks, prep, waterLogged }) {
  const on = !!checks[i.id];
  const now = prep.next?.id === i.id;
  const part = i.ml && !on ? waterLogged(i) : 0;
  return `<li class="ci ${on ? 'on' : ''} ${now ? 'now' : ''} ${i.level}" data-key="ci-${i.id}">
    <button type="button" class="ci-b" role="checkbox" aria-checked="${on}" data-act="check" data-id="${i.id}">
      <span class="box">${icon('check')}</span>
      <span class="ci-t"><small>${tx(i.when)}${LEVEL[i.level] ? ` <em>${LEVEL[i.level]}</em>` : ''}</small><b>${tx(i.t)}</b>${i.d ? `<span>${tx(i.d)}</span>` : ''}
        ${i.list ? `<span class="gl">${map(i.list, g => `<i>${tx(g)}</i>`)}</span>` : ''}
        ${part ? `<span class="part">נרשמו כבר ${part} מ"ל</span>` : ''}</span>
      <span class="ci-i">${icon(i.icon)}</span></button>
    <div class="ci-x"><details><summary>למה?</summary><p>${tx(i.why)}</p></details>${i.id === 'body' ? `<button type="button" class="link bad" data-act="sheet" data-name="pain">משהו לא בסדר</button>` : ''}</div></li>`;
}
