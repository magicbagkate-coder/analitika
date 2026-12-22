/** Browser code of the «Реклама» and «СММ» blocks; pasted into the page script, so it uses its helpers (card, table, chart, delta). */
export const MARKETING_RENDERERS = String.raw`
  var money = function (n) { return n === null || n === undefined ? '—' : Number(n).toLocaleString('ru-RU', { maximumFractionDigits: 2 }) + ' $'; };
  function renderAds(a) {
    var box = card('Реклама — за день и с начала месяца', true, 'отчёты из группы Вали (вкладка «Реклама»)' + (a && a.last_date ? ', последний день — ' + day(a.last_date) : '') + '; расход = реклама + прочие, Польша отдельно');
    if (failed(box, a)) return;
    periodTiles(box, a, [
      { label: 'Расход', key: 'spend', format: money, invert: true },
      { label: 'Продажи', key: 'sales' },
      { label: 'Цена покупателя', key: 'buyer_cost', format: money, invert: true },
      { label: 'Целевые лиды', key: 'target' },
    ]);
    var labels = a.days.map(function (d) { return day(d.date); });
    var perAccount = function (pick) { return (a.accounts || []).map(function (acc, index) { return { label: acc.account + '-й аккаунт', color: SERIES[index], data: a.days.map(function (d) { var hit = d.accounts.filter(function (x) { return x.account === acc.account; })[0]; return hit ? pick(hit) : null; }) }; }); };
    chart(card('Цена покупателя по дням, $', false, 'по аккаунтам'), 'line', labels, perAccount(function (x) { return x.buyer_cost; }));
    chart(card('Расход по дням, $', false, 'реклама + прочие, по аккаунтам'), 'bar', labels, perAccount(function (x) { return x.spend; }));
    table(card('Аккаунты — за день', false, span(a.windows.day)), ['Аккаунт', 'Расход', 'Продажи', 'Цена покупателя', 'День до этого'], a.accounts.map(function (acc) { return [acc.account + '-й', money(acc.day.spend), fmt(acc.day.sales), money(acc.day.buyer_cost), money(acc.previous_day.buyer_cost)]; }));
    table(card('Аккаунты — с начала месяца', false, span(a.windows.month) + '; прошлый месяц — ' + span(a.windows.previous_month)), ['Аккаунт', 'Расход', 'Продажи', 'Цена покупателя', 'Прошлый месяц'], a.accounts.map(function (acc) { return [acc.account + '-й', money(acc.month.spend), fmt(acc.month.sales), money(acc.month.buyer_cost), money(acc.previous_month.buyer_cost)]; }));
    var directions = function (part) { return [['Химавари', part.himawari], ['Сумки', part.bags], ['Польша (вне бюджета)', part.poland]].map(function (d) { return [d[0], money(d[1].spend), fmt(d[1].sales), d[1].sales > 0 ? money(Math.round(d[1].spend / d[1].sales * 100) / 100) : '—']; }); };
    table(card('Направления — за день', false, span(a.windows.day)), ['Направление', 'Реклама', 'Продажи', 'Цена продажи'], directions(a.day));
    table(card('Направления — с начала месяца', false, span(a.windows.month)), ['Направление', 'Реклама', 'Продажи', 'Цена продажи'], directions(a.month));
  }
  function renderSmm(s) {
    var box = card('СММ — заказы за день и с начала месяца', true, 'заказы — таблица «Заказы СММ»' + (s && s.orders_from ? ', ведётся с ' + day(s.orders_from) : '') + '; рилсы — даты выложенного контента в «анализ по товару»' + (s && s.reels_to ? ', заполнены по ' + day(s.reels_to) : ''));
    if (failed(box, s)) return;
    var total = function (part) { return { orders: part === 'previous_month' && !s.comparable ? null : s.rows.reduce(function (t, r) { return t + (r[part] || 0); }, 0), reels: s.reels[part] }; };
    periodTiles(box, { windows: s.windows, month: total('month'), previous_month: total('previous_month'), day: total('day'), previous_day: total('previous_day') }, [
      { label: 'Заказов от СММ', key: 'orders' },
      { label: 'Рилсов вышло', key: 'reels' },
    ]);
    table(box, ['СММ', 'За ' + day(s.windows.day[0]), 'За ' + day(s.windows.previous_day[0]), 'С начала месяца', 'Прошлый месяц'], s.rows.map(function (r) { return [r.smm, fmt(r.day), fmt(r.previous_day), fmt(r.month), fmt(r.previous_month)]; }));
    var lines = function (points) { return s.rows.slice(0, 8).map(function (r, index) { return { label: r.smm, color: SERIES[index], data: points.map(function (p) { var hit = p.orders.filter(function (o) { return o.smm === r.smm; })[0]; return hit ? hit.count : 0; }) }; }); };
    if (s.days && s.days.length) chart(card('Заказы по СММ по дням', true, daysNote(s.days) + '; у каждой СММ своя линия; наведите на день — покажет заказы каждой'), 'line', s.days.map(function (d) { return day(d.date); }), lines(s.days));
    if (s.weeks && s.weeks.length) chart(card('Заказы по СММ по неделям', true, 'неделя вт–пн, последняя — по вчерашний день; у каждой СММ своя линия'), 'line', s.weeks.map(function (w) { return day(w.from) + '–' + day(w.to); }), lines(s.weeks));
  }
`;
