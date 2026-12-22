/** Browser code of the «Соцсети» block (owner, 2026-12-16): Instagram 1/2 and Facebook 1/2 from the Meta agent's sheet. Uses the page script's helpers. */
export const SOCIAL_RENDERERS = String.raw`
  function socialCell(now, before) {
    if (now === null || now === undefined) return '—';
    if (before === null || before === undefined || before === 0) return fmt(now);
    var change = Math.round(((now - before) / before) * 100);
    return fmt(now) + ' (' + (change === 0 ? 'так же' : (change > 0 ? '▲ +' : '▼ ') + Math.abs(change) + '%') + ')';
  }
  function renderPublishing(s) {
    var m = s.publishing;
    if (!m || !m.days.length) return;
    var period = 'с ' + day(m.from) + ' по ' + day(m.to) + '; посты — публикации без рилсов; сутки Meta';
    var dayTotal = function (d, key) { var known = d.accounts.filter(function (x) { return x[key] !== null; }); return known.length ? known.reduce(function (t, x) { return t + x[key]; }, 0) : null; };
    var cell = function (now, prev) { if (now === null) return '—'; if (prev === null || prev === undefined) return fmt(now); var diff = now - prev; return fmt(now) + ' (' + (diff === 0 ? 'так же' : (diff > 0 ? '▲ +' : '▼ ') + Math.abs(diff)) + ')'; };
    var short = function (name) { return name.replace('Instagram ', 'Инст ').replace('Facebook ', 'ФБ '); };
    var daily = card('Рилсы и посты по дням', true, period + '; в скобках — к предыдущему дню; по аккаунтам: рилсы / посты');
    var rows = m.days.map(function (d, index) {
      var prev = index > 0 ? m.days[index - 1] : null;
      return [day(d.date), cell(dayTotal(d, 'reels'), prev ? dayTotal(prev, 'reels') : null), cell(dayTotal(d, 'posts'), prev ? dayTotal(prev, 'posts') : null)].concat(d.accounts.map(function (x) { return (x.reels === null ? '—' : fmt(x.reels)) + ' / ' + (x.posts === null ? '—' : fmt(x.posts)); }));
    }).reverse();
    table(daily, ['Дата', 'Рилсов всего', 'Постов всего'].concat(s.accounts.map(function (a) { return short(a.account); })), rows);
    table(card('Рилсы и посты за месяц', false, period), ['Аккаунт', 'Рилсов', 'Постов', 'Всего'], m.totals.map(function (t) { return [t.account, fmt(t.reels), fmt(t.posts), t.reels === null && t.posts === null ? '—' : fmt((t.reels || 0) + (t.posts || 0))]; }));
    var labels = m.days.map(function (d) { return day(d.date); });
    var perDay = function (key) { return s.accounts.map(function (a, index) { return { label: a.account, color: SERIES[index], data: m.days.map(function (d) { var hit = d.accounts.filter(function (x) { return x.account === a.account; })[0]; return hit ? hit[key] : null; }) }; }); };
    chart(card('Рилсы по дням', true, period + '; каждый аккаунт своим цветом'), 'bar', labels, perDay('reels'));
    chart(card('Посты по дням (без рилсов)', true, period), 'bar', labels, perDay('posts'));
  }
  function renderSocials(s) {
    var box = card('Соцсети — за день', true, s && s.windows ? span(s.windows.day) + ', последние сутки, которые закрыла Meta (10:00–10:00 по Киеву); таблица «Соцсети MagicBag», заполняет агент Meta; в скобках — к ' + day(s.windows.previous_day[0]) : '');
    if (failed(box, s)) return;
    if (!s.accounts || !s.accounts.length) { box.appendChild(el('div', { class: 'muted' }, 'пока нет данных')); return; }
    var head = ['Аккаунт', 'Охват', 'Просмотры', 'Взаимодействия', 'Комментарии', 'Визиты профиля', 'Новые подписчики', 'Публикаций'];
    var row = function (a, now, before) { return [a.account].concat(['reach', 'views', 'interactions', 'comments', 'profile_visits', 'new_followers', 'posts'].map(function (key) { return socialCell(a[now][key], a[before][key]); })); };
    table(box, head.concat('Подписчиков сейчас'), s.accounts.map(function (a) { return row(a, 'day', 'previous_day').concat(a.followers === null ? '—' : fmt(a.followers)); }));
    table(card('Соцсети — с начала месяца', true, span(s.windows.month) + '; в скобках — к прошлому месяцу, ' + span(s.windows.previous_month) + '; охват — сумма дневных охватов'), head, s.accounts.map(function (a) { return row(a, 'month', 'previous_month'); }));
    var labels = s.days.map(function (d) { return day(d.date); });
    var perAccount = function (key) { return s.accounts.map(function (a, index) { return { label: a.account, color: SERIES[index], data: s.days.map(function (d) { var hit = d.accounts.filter(function (x) { return x.account === a.account; })[0]; return hit ? hit[key] : null; }) }; }).filter(function (set) { return set.data.some(function (v) { return v !== null; }); }); };
    chart(card('Охват по дням', true, 'последние 30 дней, каждый аккаунт своим цветом'), 'line', labels, perAccount('reach'));
    chart(card('Комментарии по дням', false, 'Instagram; Facebook комментарии не отдаёт'), 'line', labels, perAccount('comments'));
    chart(card('Взаимодействия по дням', false, 'лайки, комментарии, сохранения, репосты и т. п.'), 'line', labels, perAccount('interactions'));
    renderPublishing(s);
  }
`;
