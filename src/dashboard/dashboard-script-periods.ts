/**
 * Browser helpers for the director's periods (owner, 2026-12-22): the last finished day against the day before it,
 * then the month so far against the same days of the month before, as two rows of tiles (the day first, as she asked). Used by every block of the page script.
 */
export const PERIOD_RENDERERS = String.raw`
  function span(window) { return window[0] === window[1] ? day(window[0]) : 'с ' + day(window[0]) + ' по ' + day(window[1]); }
  function daysNote(days) { return days.length ? span([days[0].date, days[days.length - 1].date]) : ''; }
  // invert: for costs a rise is bad news, so it is painted red.
  function delta(now, before, params) {
    if (now === null || before === null || before === undefined || before === 0) return el('div', { class: 'd muted' }, 'нет сравнения');
    var diff = params.points ? Math.round((now - before) * 10) / 10 : Math.round(((now - before) / before) * 1000) / 10;
    if (diff === 0) return el('div', { class: 'd muted' }, 'так же');
    var text = (diff > 0 ? '▲ +' : '▼ ') + String(diff).replace('.', ',') + (params.points ? ' п.п.' : '%');
    return el('div', { class: 'd ' + ((diff > 0) !== Boolean(params.invert) ? 'up' : 'down') }, text);
  }
  function tile(box, label, value, change) {
    var item = el('div', { class: 'tile' });
    item.appendChild(el('div', { class: 'muted' }, label));
    item.appendChild(el('div', { class: 'v' }, value));
    item.appendChild(change);
    box.appendChild(item);
  }
  var PERIOD_PARTS = [{ key: 'day', title: 'За день' }, { key: 'month', title: 'С начала месяца' }];
  // The shifts of the last day go first (owner, 2026-12-23); a shift is compared with the same shift of the day before.
  var SHIFT_PARTS = [{ key: 'shift_1', title: 'Первая смена', window: 'day' }, { key: 'shift_2', title: 'Вторая смена', window: 'day' }].concat(PERIOD_PARTS);
  // data holds month / previous_month / day / previous_day and windows; items: {label, key, format, points, invert}.
  function periodTiles(box, data, items, parts) {
    (parts || PERIOD_PARTS).forEach(function (part) {
      var window = part.window || part.key;
      box.appendChild(el('h3', {}, part.title + ': ' + span(data.windows[window])));
      box.appendChild(el('div', { class: 'muted' }, 'сравнение — ' + (part.window ? 'та же смена ' : '') + span(data.windows['previous_' + window])));
      var tiles = el('div', { class: 'tiles' });
      items.forEach(function (item) {
        var now = data[part.key][item.key]; var before = data['previous_' + part.key][item.key];
        tile(tiles, item.label, (item.format || fmt)(now), delta(now, before, item));
      });
      box.appendChild(tiles);
    });
  }
`;
