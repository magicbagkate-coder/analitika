/**
 * Browser code of the «Товары» block: top, ending and lying bags, each with its photo (owner, 2026-12-22: «фото прицеплены…
 * активная ссылка… чтобы открывалось и в GPT директора»). A press shows the photo large right on the page, so it
 * works inside ChatGPT too, with a link to the full photo on Google Drive.
 */
export const PRODUCT_RENDERERS = String.raw`
  // Inside ChatGPT the widget may not open tabs by itself: the link goes through its own openExternal.
  function openLink(event) {
    if (!window.openai || !window.openai.openExternal) return;
    event.preventDefault();
    window.openai.openExternal({ href: event.currentTarget.href, redirectUrl: false });
  }
  // The box stands next to the pressed row: ChatGPT's frame is as tall as the whole page, its middle may be off the screen.
  function closePhoto() { var open = document.getElementById('photo'); if (open) open.remove(); }
  function showPhoto(name, item, row) {
    closePhoto();
    var shade = el('div', { id: 'photo', class: 'shade' });
    var height = Math.min(window.innerHeight - 32, 640);
    var top = Math.max(16, Math.min(row.getBoundingClientRect().top - height / 2, window.innerHeight - height - 16));
    var box = el('div', { class: 'photobox', style: 'top:' + top + 'px;height:' + height + 'px' });
    var bar = el('div', { class: 'photobar' });
    bar.appendChild(el('b', {}, name));
    var link = el('a', { href: item.photo_link, target: '_blank', rel: 'noopener noreferrer' }, item.photo_link.indexOf('drive.google.com') > 0 ? 'Открыть на Google Диске' : 'Открыть на сайте');
    link.addEventListener('click', openLink);
    bar.appendChild(link);
    var close = el('button', {}, 'Закрыть');
    bar.appendChild(close);
    box.appendChild(bar);
    box.appendChild(el('img', { src: item.photo.replace(/=w200$/, '=w1200'), alt: name, referrerpolicy: 'no-referrer' }));
    shade.appendChild(box);
    shade.addEventListener('click', function (event) { if (event.target === shade || event.target === close) closePhoto(); });
    document.body.appendChild(shade);
    close.focus();
  }
  document.addEventListener('keydown', function (event) { if (event.key === 'Escape') closePhoto(); });
  function productCell(name, item) {
    if (!item.photo_link) { var plain = el('span', { class: 'product' }); plain.appendChild(el('span', { class: 'nophoto' }, 'нет фото')); plain.appendChild(el('span', {}, name)); return plain; }
    var link = el('a', { class: 'product', href: item.photo_link, target: '_blank', rel: 'noopener noreferrer', title: 'Показать фото крупно' });
    link.addEventListener('click', function (event) { event.preventDefault(); showPhoto(name, item, link); });
    var picture = el('img', { src: item.photo, alt: name, loading: 'lazy', width: 56, height: 56, referrerpolicy: 'no-referrer' });
    picture.addEventListener('error', function () { picture.remove(); });
    link.appendChild(picture);
    var text = el('span', {}, name);
    var notes = { other: 'на фото другой цвет', unknown: 'цвет на фото может отличаться' };
    if (notes[item.colour]) text.appendChild(el('span', { class: 'muted other' }, notes[item.colour]));
    link.appendChild(text);
    return link;
  }
  function renderProducts(p) {
    var note = 'продажи — 1С, все склады; остаток — INSTAGRAM, Одесса, Galantyle_Сумки, Раса; рилсы — «анализ по товару»; нажмите на фото — откроется крупно';
    var first = card('Топ продаж за день', false, (p && p.day ? span(p.day) + '; ' : '') + note);
    if (failed(first, p)) return;
    table(first, ['Модель', 'Продано за день', 'С начала месяца', 'Остаток', 'Рилсов'], p.top_day.map(function (r) { return [productCell(r.article, r), fmt(r.sold_day), fmt(r.sold_month), fmt(r.stock), fmt(r.reels)]; }));
    table(card('Топ продаж с начала месяца', false, span(p.month) + '; ' + note), ['Модель', 'Продано', 'Из них за ' + day(p.day[1]), 'Остаток', 'Рилсов'], p.top.map(function (r) { return [productCell(r.article, r), fmt(r.sold_month), fmt(r.sold_day), fmt(r.stock), fmt(r.reels)]; }));
    table(card('Заканчивается (продаётся, остатка мало)', false, 'по продажам за 2 недели, ' + span(p.window_2w) + '; ' + note), ['Модель', 'Продано за 2 нед.', 'Остаток', 'Рилсов'], p.ending.map(function (r) { return [productCell(r.article, r), fmt(r.sold_2w), fmt(r.stock), fmt(r.reels)]; }));
    table(card('Лежит без продаж 4 недели (остаток ≥5)', false, span(p.window_4w) + '; ' + note + '; только товар, последняя накладная которого старше 4 недель'), ['Модель', 'Продано 4 нед.', 'Остаток', 'Рилсов'], p.lying.map(function (r) { return [productCell(r.article, r), fmt(r.sold_4w), fmt(r.stock), fmt(r.reels)]; }));
  }
`;
