/** Browser code of the «Соцсети» block (owner, 2026-12-16): Instagram 1/2 and Facebook 1/2 from the Meta agent's sheet. Uses the page script's helpers. */
export const SOCIAL_RENDERERS = String.raw`
  function socialCell(now, before) {
    if (now === null || now === undefined) return '—';
    if (before === null || before === undefined || before === 0) return fmt(now);
    var change = Math.round(((now - before) / before) * 100);
    return fmt(now) + ' (' + (change === 0 ? 'так же' : (change > 0 ? '▲ +' : '▼ ') + Math.abs(change) + '%') + ')';
  }
  function renderPublishing(s) {
    var m = s.month;
    if (!m || !m.days.length) return;
    var period = 'с ' + day(m.from) + ' по ' + day(m.to) + '; посты — публикации без рилсов; сутки Meta';
    var last = m.days[m.days.length - 1]; var before = m.days.length > 1 ? m.days[m.days.length - 2] : null;
    var dayTotal = function (d, key) { if (!d) return null; var known = d.accounts.filter(function (x) { return x[key] !== null; }); return known.length ? known.reduce(function (t, x) { return t + x[key]; }, 0) : null; };
    var vsDay = function (now, prev) { if (now === null || prev === null) return el('div', { class: 'd muted' }, 'нет сравнения'); var diff = now - prev; return el('div', { class: 'd ' + (diff === 0 ? 'muted' : diff > 0 ? 'up' : 'down') }, diff === 0 ? 'так же, как ' + day(before.date) : (diff > 0 ? '▲ +' : '▼ ') + Math.abs(diff) + ' к ' + day(before.date)); };
    var dayBox = card('Рилсы и посты за ' + day(last.date), true, 'последний день, который Meta уже закрыла (агент вносит его в 10:30 следующего дня); в скобках — к предыдущему дню');
    var tiles = el('div', { class: 'tiles' });
    tile(tiles, 'Рилсов за день', fmt(dayTotal(last, 'reels')), vsDay(dayTotal(last, 'reels'), dayTotal(before, 'reels')));
    tile(tiles, 'Постов за день', fmt(dayTotal(last, 'posts')), vsDay(dayTotal(last, 'posts'), dayTotal(before, 'posts')));
    dayBox.appendChild(tiles);
    var cell = function (now, prev) { if (now === null) return '—'; if (prev === null || prev === undefined) return fmt(now); var diff = now - prev; return fmt(now) + ' (' + (diff === 0 ? 'так же' : (diff > 0 ? '▲ +' : '▼ ') + Math.abs(diff)) + ')'; };
    table(dayBox, ['Аккаунт', 'Рилсов', 'Постов'], last.accounts.map(function (x) { var prev = before ? before.accounts.filter(function (y) { return y.account === x.account; })[0] : null; return [x.account, cell(x.reels, prev ? prev.reels : null), cell(x.posts, prev ? prev.posts : null)]; }));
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
    var box = card('Соцсети — последние 7 дней', true, s && s.window ? 'с ' + day(s.window[0]) + ' по ' + day(s.window[1]) + ' (сутки Meta: 10:00–10:00 по Киеву); таблица «Соцсети MagicBag», заполняет агент Meta; в скобках — к предыдущим 7 дням; охват — сумма дневных охватов' : '');
    if (failed(box, s)) return;
    if (!s.accounts || !s.accounts.length) { box.appendChild(el('div', { class: 'muted' }, 'пока нет данных')); return; }
    table(box, ['Аккаунт', 'Охват', 'Просмотры', 'Взаимодействия', 'Комментарии', 'Визиты профиля', 'Новые подписчики', 'Публикаций', 'Подписчиков сейчас'], s.accounts.map(function (a) {
      var n = a.this_week; var b = a.last_week;
      return [a.account, socialCell(n.reach, b.reach), socialCell(n.views, b.views), socialCell(n.interactions, b.interactions), socialCell(n.comments, b.comments), socialCell(n.profile_visits, b.profile_visits), socialCell(n.new_followers, b.new_followers), socialCell(n.posts, b.posts), a.followers === null ? '—' : fmt(a.followers)];
    }));
    var labels = s.days.map(function (d) { return day(d.date); });
    var perAccount = function (key) { return s.accounts.map(function (a, index) { return { label: a.account, color: SERIES[index], data: s.days.map(function (d) { var hit = d.accounts.filter(function (x) { return x.account === a.account; })[0]; return hit ? hit[key] : null; }) }; }).filter(function (set) { return set.data.some(function (v) { return v !== null; }); }); };
    chart(card('Охват по дням', true, 'последние 30 дней, каждый аккаунт своим цветом'), 'line', labels, perAccount('reach'));
    chart(card('Комментарии по дням', false, 'Instagram; Facebook комментарии не отдаёт'), 'line', labels, perAccount('comments'));
    chart(card('Взаимодействия по дням', false, 'лайки, комментарии, сохранения, репосты и т. п.'), 'line', labels, perAccount('interactions'));
    renderPublishing(s);
  }
`;
