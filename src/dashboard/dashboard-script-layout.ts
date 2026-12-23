/**
 * Browser code that lays the page out from data.layout (2026-12-16: the director's assistant arranges the tabs): tab buttons in
 * order, then each tab's live blocks and «panel:<id>» panels top to bottom; a panel placed nowhere ends the tab named in it.
 * Uses the page script's renderers and helpers.
 */
export const LAYOUT_RENDERERS = String.raw`
  var BLOCKS = {
    sales: function (d) { renderSales(d.sales, (d.dynamics || {}).shifts); },
    margin: function (d) { renderMargin(d.margin, d.sales); },
    ads: function (d) { renderAds(d.ads); },
    smm: function (d) { renderSmm(d.smm); },
    socials: function (d) { renderSocials(d.socials); },
    returns: function (d) { renderReturns(d.returns); },
    money: function (d) { var s = d.dynamics || {}; renderDynamics(s.error ? s : s.money); },
    shifts: function (d) { var s = d.dynamics || {}; renderShifts(s.error ? s : s.shifts || []); },
    managers: function (d) { renderManagers(d.managers); },
    touches: function (d) { renderTouches(d.touches); },
    products: function (d) { renderProducts(d.products); },
  };
  var FULL = { tabs: [{ name: 'Главная', items: Object.keys(BLOCKS) }] };
  function tabsOf(data) {
    var layout = data.layout && data.layout.tabs && data.layout.tabs.length ? data.layout : FULL;
    var tabs = layout.tabs.map(function (tab) { return { name: tab.name, items: tab.items.slice() }; });
    var placed = [];
    tabs.forEach(function (tab) { tab.items.forEach(function (item) { if (item.indexOf('panel:') === 0) placed.push(item.slice(6)); }); });
    (data.panels || []).forEach(function (panel) {
      if (placed.indexOf(panel.id) >= 0) return;
      var home = tabs.filter(function (tab) { return tab.name === panel.tab; })[0];
      if (!home) { home = { name: panel.tab, items: [] }; tabs.push(home); }
      home.items.push('panel:' + panel.id);
    });
    return tabs;
  }
  function renderTabs(tabs) {
    var nav = document.getElementById('tabs');
    nav.textContent = '';
    if (!tabs.some(function (tab) { return tab.name === activeTab; })) activeTab = tabs[0].name;
    if (tabs.length === 1) return;
    tabs.forEach(function (tab) {
      var button = el('button', { class: tab.name === activeTab ? 'on' : '' }, tab.name);
      button.addEventListener('click', function () { activeTab = tab.name; render(); });
      nav.appendChild(button);
    });
  }
  function render() {
    var data = lastData;
    charts.forEach(function (c) { c.destroy(); });
    charts = [];
    main.textContent = '';
    var tabs = tabsOf(data);
    renderTabs(tabs);
    var panels = data.panels || [];
    tabs.filter(function (tab) { return tab.name === activeTab; })[0].items.forEach(function (item) {
      if (item.indexOf('panel:') === 0) { var panel = panels.filter(function (p) { return p.id === item.slice(6); })[0]; if (panel) renderPanel(panel); return; }
      if (BLOCKS[item]) BLOCKS[item](data);
    });
  }
`;
