/* =====================================================================
   TAB 5: EXTRA ANALYSES
   Separate, self-contained file. It changes no function in app.js; it only
   reads shared helpers (LANG, THEME, INFO_CATALOG, getChartThemePalette).
   Data: /data/extra_analyses.json (analysis notebook, Section 10.9).
   ===================================================================== */
(function () {
  'use strict';

  const XA = { data: null, geo: null, ready: false, loading: false,
    burdenMode: 'el', timingMode: 'el', residMode: 'simple',
    maps: {}, layers: {}, legends: {}, charts: {} };
  window.EXTRA_ANALYSES = XA; // for debugging

  const COL = { eu: '#D97706', as: '#0284C7', hi: '#B45309', rose: '#E11D48' };
  const RAMP = {
    el: ['#FEF3C7', '#FDE68A', '#FCD34D', '#F59E0B', '#D97706', '#92400E'],
    su: ['#E0F2FE', '#BAE6FD', '#7DD3FC', '#38BDF8', '#0284C7', '#075985'],
    ses: ['#F7FCB9', '#D9F0A3', '#ADDD8E', '#78C679', '#41AB5D', '#238443', '#005A32'],
    dur: ['#FEF3C7', '#FDE68A', '#FBBF24', '#D97706', '#B45309', '#78350F']
  };
  // Same class breaks as the other tabs (app.js getLayerConfig)
  const BREAKS = { ses: [127, 134, 139, 144, 150, 156, 165, 178], dur: [0, 60, 100, 150, 200, 250, 400] };

  // ---------------------------------------------------------------- helpers
  const lang = () => (typeof LANG !== 'undefined' && LANG === 'en') ? 'en' : 'tr';
  const isDark = () => document.documentElement.getAttribute('data-theme') === 'dark';
  const $ = id => document.getElementById(id);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const loc = () => (lang() === 'en' ? 'en-US' : 'tr-TR');
  const fmt = (v, d = 0) => (v == null || isNaN(v)) ? '–' : Number(v).toLocaleString(loc(), { minimumFractionDigits: d, maximumFractionDigits: d });
  const pFmt = p => (p < 0.001 ? '< 0.001' : '= ' + Number(p).toFixed(p < 0.01 ? 4 : 3));
  const palette = () => (typeof getChartThemePalette === 'function') ? getChartThemePalette()
    : { grid: '#EAECF0', tickX: '#5B6678', tickY: '#344054', fontColor: '#182230' };

  function T(tr, en) { return lang() === 'en' ? en : tr; }
  const pct = (v, d = 1) => (lang() === 'en' ? `${fmt(v, d)}%` : `%${fmt(v, d)}`);

  const SIDE = { Europe: ['Avrupa (BEDAŞ)', 'Europe (BEDAŞ)'], Asia: ['Asya (AYEDAŞ)', 'Asia (AYEDAŞ)'] };
  const sideLbl = s => (SIDE[s] ? T(SIDE[s][0], SIDE[s][1]) : s);
  const sideTag = s => `<span class="xa-tag ${s === 'Europe' ? 'eu' : 'as'}">${esc(sideLbl(s))}</span>`;
  const SESG = {
    'Low (Bottom 13)': ['Düşük (alt 13)', 'Low (bottom 13)'],
    'Medium (14-26)': ['Orta (14–26)', 'Medium (14–26)'],
    'High (Top 13)': ['Yüksek (üst 13)', 'High (top 13)']
  };
  const sesLbl = g => (SESG[g] ? T(SESG[g][0], SESG[g][1]) : g);
  const BLOCK = {
    'Night (00:00-06:00)': ['Gece (00:00–06:00)', 'Night (00:00–06:00)'],
    'Morning (06:00-12:00)': ['Sabah (06:00–12:00)', 'Morning (06:00–12:00)'],
    'Afternoon (12:00-18:00)': ['Öğleden sonra (12:00–18:00)', 'Afternoon (12:00–18:00)'],
    'Evening (18:00-24:00)': ['Akşam (18:00–24:00)', 'Evening (18:00–24:00)']
  };
  const TYPE = {
    'Administrative (demolition / new connection)': ['Planlı (yıkım / yeni bağlantı)', 'Planned (demolition / new connection)', 'plan'],
    'Reason not entered': ['Neden girilmemiş', 'Reason not entered', 'unknown'],
    'Fault or network work': ['Arıza / şebeke çalışması', 'Fault / network work', 'fault']
  };
  const typeTag = t => { const m = TYPE[t] || [t, t, 'unknown']; return `<span class="xa-tag ${m[2]}">${esc(T(m[0], m[1]))}</span>`; };
  const CAUSE = {
    'Energy, pumping or treatment': ['Enerji, terfi veya arıtma', 'Energy, pumping or treatment'],
    'Low pressure': ['Basınç düşüklüğü', 'Low pressure'],
    'Main transmission line': ['Ana isale hattı', 'Main transmission line'],
    'Network pipe failure': ['Şebeke hattı arızası', 'Network pipe failure'],
    'Network works and valves': ['Şebeke çalışması ve vanalar', 'Network works and valves']
  };
  const causeLbl = c => (CAUSE[c] ? T(CAUSE[c][0], CAUSE[c][1]) : c);
  const MONTHS_TR = { Jan: 'Oca', Feb: 'Şub', Mar: 'Mar', Apr: 'Nis', May: 'May', Jun: 'Haz', Jul: 'Tem', Aug: 'Ağu', Sep: 'Eyl', Oct: 'Eki', Nov: 'Kas', Dec: 'Ara' };
  const monLbl = m => (lang() === 'en' ? m : (MONTHS_TR[m] || m));
  const ymLbl = ym => { const [y, mo] = ym.split('-'); const k = Object.keys(MONTHS_TR)[Number(mo) - 1]; return `${monLbl(k)} ${y}`; };

  function districtRec(name) { return (XA.data.districts || []).find(d => d.district === name); }

  // ---------------------------------------------------------------- info catalog
  function registerInfo() {
    if (typeof INFO_CATALOG === 'undefined') return;
    const src = 'VBA111E analiz notebook\'u, Bölüm 10 • BEDAŞ & AYEDAŞ Oca–Haz 2026 (62.822 kayıt) • İSKİ May 2022–Şub 2024 (11.913 kayıt) • TÜİK SES-2023.';
    const srcEn = 'VBA111E analysis notebook, Section 10 • BEDAŞ & AYEDAŞ Jan–Jun 2026 (62,822 records) • İSKİ May 2022–Feb 2024 (11,913 records) • TÜİK SES-2023.';
    const add = (k, tr, en) => { INFO_CATALOG[k] = { tr: { ...tr, src }, en: { ...en, src: srcEn } }; };
    add('xa_burden',
      { title: 'Kişi-Saat Kaybı (Kesinti Yükü)', what: 'Her ilçede kesintilerin toplam mağduriyetini gösterir: kaç kesinti olduğu, kaç abonenin etkilendiği ve ne kadar sürdüğü birlikte hesaba katılır.', how: 'Elektrik: etkilenen abone × süre (saat) toplanır, 100.000 kişi ve ay başına bölünür. Su: toplam kesinti saati, 100.000 kişi ve ay başına. Koyu renk = ağır yük.' },
      { title: 'Subscriber-Hours Lost (Outage Burden)', what: 'Shows the total hardship from outages in each district, combining how many outages, how many subscribers and how long.', how: 'Electricity: affected subscribers × duration (hours), summed and divided per 100,000 residents per month. Water: total outage hours per 100,000 residents per month. Darker = heavier.' });
    add('xa_timing',
      { title: 'Ne Zaman Kesiliyor?', what: 'Kesintilerin günün hangi saatinde ve hangi ayda başladığını basit sayımlarla gösterir; test yoktur.', how: 'Çubuklar her başlangıç saatinin kesintilerdeki payını (%) verir. Tablo günü 6 saatlik dört eşit dilime böler.' },
      { title: 'When Do Outages Happen?', what: 'Shows by simple counts at which hour and in which month outages start; no test.', how: 'Bars give each start hour\'s share of outages (%). The table splits the day into four equal 6-hour blocks.' });
    add('xa_records',
      { title: 'Rekor Kesintiler', what: 'En uzun süren tek seferlik elektrik ve su kesintilerini listeler.', how: 'Planlı kesintiler (yıkım, yeni bağlantı) ayrı etiketle gösterilir; arıza kaynaklı en uzun kesinti ayrıca yazılır.' },
      { title: 'Record Outages', what: 'Lists the longest single electricity and water outages.', how: 'Planned cuts (demolition, new connection) carry their own label; the longest fault outage is shown separately.' });
    add('xa_causes',
      { title: 'Su Kesintisi Nedenleri', what: 'İSKİ kayıtlarındaki 37 neden etiketini 5 gruba toplar ve SES gruplarına göre dağılımını karşılaştırır.', how: 'Her çubuk bir SES grubudur; renkli parçalar nedenlerin payını (%) gösterir. Sadece paylar verilir, test yapılmaz.' },
      { title: 'Water Outage Causes', what: 'Groups the 37 İSKİ reason labels into 5 causes and compares their mix across SES groups.', how: 'Each bar is one SES group; the coloured parts show the share (%) of each cause. Shares only, no test.' });
    add('xa_resid',
      { title: 'Artık (Residual) Analizi', what: 'Basit doğrusal regresyonla her ilçenin SES skoruna göre beklenen medyan kesinti süresini bulur.', how: 'Artık = gerçek − beklenen. Sağdaki çubuklar beklenenden uzun kesinti demektir. "SES + Yaka" modeli şirket farkını da hesaba katar.' },
      { title: 'Residual Analysis', what: 'A simple linear regression gives each district\'s expected median outage duration from its SES score.', how: 'Residual = observed − expected. Bars to the right mean longer outages than expected. The "SES + Side" model also accounts for the company difference.' });
    add('xa_maps',
      { title: 'SES ve Süre Yan Yana', what: 'Solda TÜİK SES-2023 skoru, sağda elektrik medyan kesinti süresi aynı İstanbul haritasında gösterilir.', how: 'İki harita birlikte yakınlaşır. Renk kırılımları 1. sekmedeki haritayla aynıdır.' },
      { title: 'SES and Duration Side by Side', what: 'Left: TÜİK SES-2023 score; right: electricity median outage duration, on the same Istanbul map.', how: 'Both maps zoom together. Colour breaks are the same as on tab 1.' });
    add('xa_priority',
      { title: 'Öncelikli Müdahale Listesi', what: 'Her kurum için geliri düşük, kesinti yükü ağır ve nüfusu kalabalık ilçeleri öne alarak ilk 5 ilçeyi sıralar.', how: 'Öncelik puanı = (düşük SES sırası + kesinti yükü sırası + nüfus sırası) / 3, üçü de 0–100 yüzdelik. SES İstanbul geneline, yük ve nüfus kurumun kendi ilçelerine göre sıralanır.' },
      { title: 'Priority Intervention List', what: 'Ranks the top 5 districts per operator, putting low-income, heavily affected and populous districts first.', how: 'Priority score = (low-SES rank + burden rank + population rank) / 3, all 0–100 percentiles. SES is ranked city-wide; burden and population within the operator\'s own districts.' });
  }

  // ---------------------------------------------------------------- load
  async function ensureLoaded() {
    if (XA.ready || XA.loading) return;
    XA.loading = true;
    try {
      const [dRes, gRes] = await Promise.all([fetch('/data/extra_analyses.json'), fetch('/istanbul_39_ilce.geojson')]);
      if (!dRes.ok || !gRes.ok) throw new Error('veri yok');
      XA.data = await dRes.json();
      XA.geo = await gRes.json();
      XA.ready = true;
      renderAll(true);
    } catch (e) {
      const box = $('xaBurdenSide');
      if (box) box.innerHTML = `<div class="xa-loading">${T('Ek analiz verisi yüklenemedi (public/data/extra_analyses.json).', 'Could not load extra analysis data (public/data/extra_analyses.json).')}</div>`;
    } finally {
      XA.loading = false;
    }
  }

  // ---------------------------------------------------------------- maps
  function tileLayer() {
    const url = isDark()
      ? 'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}'
      : 'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}';
    return L.tileLayer(url, { attribution: 'Tiles &copy; Esri | TÜİK & İBB Açık Veri', maxZoom: 16, minZoom: 8 });
  }

  function makeMap(id) {
    if (XA.maps[id]) return XA.maps[id];
    const m = L.map(id, { zoomControl: true, scrollWheelZoom: false, zoomSnap: 0.25 }).setView([41.08, 28.94], 9);
    m._xaTiles = tileLayer().addTo(m);
    XA.maps[id] = m;
    return m;
  }

  function refreshTiles() {
    Object.values(XA.maps).forEach(m => {
      if (m._xaTiles) m.removeLayer(m._xaTiles);
      m._xaTiles = tileLayer().addTo(m);
      m._xaTiles.bringToBack();
    });
  }

  function colorFor(v, breaks, colors) {
    for (let i = breaks.length - 2; i >= 0; i--) if (v >= breaks[i]) return colors[Math.min(i, colors.length - 1)];
    return colors[0];
  }

  function niceRound(v) {
    if (v <= 0) return 0;
    const p = Math.pow(10, Math.floor(Math.log10(v)) - 1);
    return Math.round(v / p) * p;
  }

  function quantileBreaks(vals, k) {
    const s = vals.filter(v => v != null && !isNaN(v)).sort((a, b) => a - b);
    const br = [Math.floor(s[0])];
    for (let i = 1; i < k; i++) br.push(niceRound(s[Math.floor(i * s.length / k)]));
    br.push(Math.ceil(s[s.length - 1]));
    return br.filter((v, i, a) => i === 0 || v > a[i - 1]);
  }

  function setLegend(mapId, title, breaks, colors, digits) {
    const m = XA.maps[mapId];
    if (XA.legends[mapId]) m.removeControl(XA.legends[mapId]);
    const ctl = L.control({ position: 'topright' });
    ctl.onAdd = () => {
      const div = L.DomUtil.create('div', 'legend xa-legend');
      let h = `<h4>${esc(title)}</h4>`;
      for (let i = 0; i < breaks.length - 1; i++) {
        h += `<div class="legend-item"><span class="legend-swatch" style="background:${colors[Math.min(i, colors.length - 1)]}"></span>${fmt(breaks[i], digits)} – ${fmt(breaks[i + 1], digits)}</div>`;
      }
      div.innerHTML = h;
      return div;
    };
    ctl.addTo(m);
    XA.legends[mapId] = ctl;
  }

  function drawChoropleth(mapId, valueOf, breaks, colors, tooltipOf) {
    const m = makeMap(mapId);
    if (XA.layers[mapId]) m.removeLayer(XA.layers[mapId]);
    const layer = L.geoJSON(XA.geo, {
      style: f => {
        const rec = districtRec(f.properties.name);
        const v = rec ? valueOf(rec) : null;
        return { fillColor: v == null ? '#cccccc' : colorFor(v, breaks, colors), fillOpacity: 0.82,
          color: isDark() ? '#0F172A' : '#FFFFFF', weight: 1.1 };
      },
      onEachFeature: (f, lyr) => {
        const rec = districtRec(f.properties.name);
        if (rec) lyr.bindTooltip(tooltipOf(rec), { sticky: true });
        lyr.on('mouseover', () => lyr.setStyle({ weight: 2.6, color: '#1E6B5C' }));
        lyr.on('mouseout', () => layer.resetStyle(lyr));
      }
    }).addTo(m);
    XA.layers[mapId] = layer;
  }

  // ---------------------------------------------------------------- 1. burden
  function renderBurden() {
    const D = XA.data, B = D.burden, el = XA.burdenMode === 'el';
    $('xaBurdenEl').classList.toggle('active', el);
    $('xaBurdenSu').classList.toggle('active', !el);
    const key = el ? 'el_burden_per_100k_month' : 'su_hours_per_100k_month';
    const vals = D.districts.map(d => d[key]);
    const breaks = quantileBreaks(vals, 6);
    const colors = el ? RAMP.el : RAMP.su;
    const unit = el ? T('abone-saat / 100k kişi / ay', 'subscriber-hours / 100k / month') : T('saat / 100k kişi / ay', 'hours / 100k / month');
    drawChoropleth('xaBurdenMap', r => r[key], breaks, colors, r =>
      `<b>${esc(r.district)}</b> · ${esc(sideLbl(r.side))}<br>${T('Yük', 'Burden')}: <b>${fmt(r[key], el ? 0 : 1)}</b> ${esc(unit)}<br>SES-2023: ${fmt(r.ses_2023_score)} (${esc(sesLbl(r.ses_group))})`);
    setLegend('xaBurdenMap', el ? T('Elektrik yükü (abone-saat/100k/ay)', 'Electricity burden (sub-h/100k/mo)') : T('Su yükü (saat/100k/ay)', 'Water burden (h/100k/mo)'), breaks, colors, el ? 0 : 1);

    const sp = el ? B.spearman.all : B.spearman.water_all;
    const sig = sp.p < 0.05;
    const top = [...D.districts].sort((a, b) => b[key] - a[key]).slice(0, 10);
    const kpis = el ? `
      <div class="xa-kpis">
        <div class="xa-kpi"><div class="lbl">${T('İstanbul toplamı', 'Istanbul total')}</div><div class="val amber">${fmt(B.total_subscriber_hours / 1e6, 1)} ${T('milyon', 'million')}</div><div class="sub">${T('abone-saat, 6 ayda', 'subscriber-hours in 6 months')}</div></div>
        <div class="xa-kpi"><div class="lbl">SES ↔ ${T('yük', 'burden')} (Spearman)</div><div class="val ${sig ? 'primary' : ''}">ρ = ${fmt(sp.rho, 2)}</div><div class="sub">p ${pFmt(sp.p)} · ${T('Avrupa', 'Europe')} ρ = ${fmt(B.spearman.europe.rho, 2)}, ${T('Asya', 'Asia')} ρ = ${fmt(B.spearman.asia.rho, 2)}</div></div>
        <div class="xa-kpi"><div class="lbl">${T('Yoğunlaşma', 'Concentration')}</div><div class="val">${pct(B.top1_share * 100, 1)}</div><div class="sub">${T('yükün en büyük %1 kesintiden geliyor', 'of the burden comes from the largest 1% of outages')}</div></div>
      </div>` : `
      <div class="xa-kpis">
        <div class="xa-kpi"><div class="lbl">${T('Kapsam', 'Coverage')}</div><div class="val water">${fmt(D.meta.su_records_used)}</div><div class="sub">${T('su kesintisi, ', 'water outages, ')}${fmt(D.meta.su_months, 1)} ${T('ay', 'months')}</div></div>
        <div class="xa-kpi"><div class="lbl">SES ↔ ${T('su yükü', 'water burden')} (Spearman)</div><div class="val">ρ = ${fmt(sp.rho, 2)}</div><div class="sub">p ${pFmt(sp.p)} · ${sig ? T('anlamlı', 'significant') : T('anlamlı değil', 'not significant')}</div></div>
        <div class="xa-kpi"><div class="lbl">${T('Abone sayısı', 'Subscriber count')}</div><div class="val">–</div><div class="sub">${T('İSKİ verisinde yok; sadece süre kullanıldı', 'not in İSKİ data; only duration used')}</div></div>
      </div>`;
    const rows = top.map((d, i) => `<tr><td>${i + 1}</td><td class="td-accent">${esc(d.district)}</td><td>${sideTag(d.side)}</td><td class="num">${fmt(d.ses_2023_score)}</td><td class="num"><b>${fmt(d[key], el ? 0 : 1)}</b></td></tr>`).join('');
    const formula = el
      ? T('<b>Nasıl hesaplandı?</b> Her kesinti için <b>etkilenen abone × süre (saat)</b> = abone-saat. İlçedeki tüm kesintiler toplanır, nüfusa ve 6 aya bölünür, 100.000 ile çarpılır. Örnek: 200 evin elektriği 3 saat giderse 600 abone-saat. Bir abone bir hane ya da işyeridir, kişi değildir.',
          '<b>How is it calculated?</b> For each outage, <b>affected subscribers × duration (hours)</b> = subscriber-hours. All outages in the district are summed, divided by population and 6 months, times 100,000. Example: 200 homes without power for 3 hours = 600 subscriber-hours. A subscriber is a household or business, not a person.')
      : T('<b>Nasıl hesaplandı?</b> İSKİ verisinde abone sayısı olmadığı için ilçedeki tüm su kesintilerinin <b>toplam süresi (saat)</b> alınır, ay sayısına ve nüfusa bölünür, 100.000 ile çarpılır.',
          '<b>How is it calculated?</b> İSKİ data has no subscriber count, so the <b>total duration (hours)</b> of all water outages in the district is divided by the number of months and population, times 100,000.');
    $('xaBurdenSide').innerHTML = kpis + `
      <div class="table-scroll"><table><thead><tr><th>#</th><th>${T('İlçe', 'District')}</th><th>${T('Yaka', 'Side')}</th><th class="num">SES</th><th class="num">${esc(unit)}</th></tr></thead><tbody>${rows}</tbody></table></div>
      <div class="xa-formula">${formula}</div>`;
  }

  // ---------------------------------------------------------------- 2. timing
  function renderTiming() {
    const Tm = XA.data.timing, el = XA.timingMode === 'el';
    $('xaTimingEl').classList.toggle('active', el);
    $('xaTimingSu').classList.toggle('active', !el);
    const share = el ? Tm.el_hour_share : Tm.su_hour_share;
    const base = el ? (isDark() ? 'rgba(217,119,6,0.55)' : 'rgba(217,119,6,0.45)') : (isDark() ? 'rgba(2,132,199,0.55)' : 'rgba(2,132,199,0.42)');
    const pal = palette();
    if (XA.charts.hour) XA.charts.hour.destroy();
    XA.charts.hour = new Chart($('xaHourChart'), {
      type: 'bar',
      data: { labels: share.map((_, h) => String(h).padStart(2, '0') + ':00'),
        datasets: [{ data: share, backgroundColor: base, borderRadius: 4, borderSkipped: 'bottom' }] },
      options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false },
        title: { display: true, text: el ? T('Elektrik: başlangıç saatine göre kesinti payı (%)', 'Electricity: share of outages by start hour (%)') : T('Su: başlangıç saatine göre kesinti payı (%)', 'Water: share of outages by start hour (%)'), color: pal.fontColor, font: { size: 12.5, weight: '700' } },
        tooltip: { callbacks: { label: c => `${pct(c.parsed.y, 1)}` } } },
        scales: { x: { grid: { display: false }, ticks: { color: pal.tickX, maxRotation: 0, autoSkip: true, maxTicksLimit: 12 } },
          y: { grid: { color: pal.grid }, ticks: { color: pal.tickY, callback: v => pct(v, 0) } } } }
    });

    const rows = Tm.blocks.map(b => {
      const lbl = BLOCK[b.block] ? T(BLOCK[b.block][0], BLOCK[b.block][1]) : b.block;
      return `<tr><td>${esc(lbl)}</td><td class="num">${pct(b['el_share_%'], 1)}</td><td class="num">${fmt(b.el_median_min)}</td><td class="num">${pct(b['su_share_%'], 1)}</td><td class="num">${fmt(b.su_median_min)}</td></tr>`;
    }).join('');
    const pkEl = Tm.el_hour_share.indexOf(Math.max(...Tm.el_hour_share));
    const pkSu = Tm.su_hour_share.indexOf(Math.max(...Tm.su_hour_share));
    $('xaTimingSide').innerHTML = `
      <div class="table-scroll"><table><thead><tr><th>${T('Zaman dilimi', 'Time block')}</th><th class="num">⚡ %</th><th class="num">⚡ ${T('medyan dk', 'median min')}</th><th class="num">💧 %</th><th class="num">💧 ${T('medyan dk', 'median min')}</th></tr></thead><tbody>${rows}</tbody></table></div>
      <div class="xa-result">${T(
        `<b>Özet:</b> En yoğun başlangıç saati elektrikte <b>${pkEl}:00–${pkEl + 1}:00</b>, suda <b>${pkSu}:00–${pkSu + 1}:00</b>. Kesintilerin çoğu mesai saatinde başlıyor, bu da planlı çalışmalara uyuyor. Gece başlayan elektrik kesintileri en kısa olanlar (medyan ${fmt(Tm.blocks[0].el_median_min)} dk).`,
        `<b>Summary:</b> The busiest start hour is <b>${pkEl}:00–${pkEl + 1}:00</b> for electricity and <b>${pkSu}:00–${pkSu + 1}:00</b> for water. Most outages start during working hours, which fits planned work. Night electricity outages are the shortest (median ${fmt(Tm.blocks[0].el_median_min)} min).`)}</div>`;

    const elRows = Tm.el_monthly.map(m => `<tr><td>${esc(ymLbl(m.month))}</td><td class="num">${fmt(m.outages)}</td><td class="num">${fmt(m.median_min)}</td><td class="num">${fmt(m.subscriber_hours_million, 2)}</td></tr>`).join('');
    const suRows = Tm.su_month_of_year.map(m => `<tr><td>${esc(monLbl(m.month))}</td><td class="num">${fmt(m.avg_outages, 0)}</td><td class="num">${m.n_months}</td></tr>`).join('');
    $('xaTimingMonthly').innerHTML = `
      <div class="xa-grid-2-even">
        <div><div class="xa-sub-title">⚡ ${T('Elektrik: aylara göre (2026)', 'Electricity: by month (2026)')}</div>
          <div class="table-scroll"><table><thead><tr><th>${T('Ay', 'Month')}</th><th class="num">${T('Kesinti', 'Outages')}</th><th class="num">${T('Medyan dk', 'Median min')}</th><th class="num">${T('Abone-saat (milyon)', 'Sub-hours (million)')}</th></tr></thead><tbody>${elRows}</tbody></table></div>
          <div class="xa-note">${T('Ocak en yoğun ay; medyan süre Ocak\'tan Haziran\'a düzenli olarak kısalıyor.', 'January is the busiest month; the median duration falls steadily from January to June.')}</div></div>
        <div><div class="xa-sub-title">💧 ${T('Su: yılın aylarına göre ortalama kesinti', 'Water: average outages by month of year')}</div>
          <div class="table-scroll"><table><thead><tr><th>${T('Ay', 'Month')}</th><th class="num">${T('Ort. kesinti / ay', 'Avg outages / month')}</th><th class="num">${T('Ay sayısı', 'Months')}</th></tr></thead><tbody>${suRows}</tbody></table></div>
          <div class="xa-note">${T('Haziran 2022–Ocak 2024 arasındaki tam aylar kullanıldı. Her ay yalnızca 1–2 kez geçtiği için yaz artışı güvenilir bir mevsim örüntüsü sayılmamalı.', 'Full months June 2022–January 2024 only. Each month appears only once or twice, so the summer rise is not a reliable seasonal pattern.')}</div></div>
      </div>`;
  }

  // ---------------------------------------------------------------- 3. records
  function renderRecords() {
    const R = XA.data.records;
    const elRows = R.electricity.map((r, i) => `<tr><td>${i + 1}</td><td class="td-accent">${esc(r.district)}</td><td>${sideTag(r.side)}</td><td>${esc(r.start_tr.slice(0, 10))}</td><td class="num"><b>${fmt(r.hours, 1)}</b></td><td class="num">${fmt(r.effected_subscribers)}</td><td>${typeTag(r.type)}</td><td style="font-size:11px">${esc(r.reason)}</td></tr>`).join('');
    const suRows = R.water.map((r, i) => `<tr><td>${i + 1}</td><td class="td-accent">${esc(r.district)}</td><td>${esc(r.start_dt.slice(0, 10))}</td><td class="num"><b>${fmt(r.hours, 1)}</b></td><td style="font-size:11px">${esc(r.reason)}${r.hours > 168 ? ` <span class="xa-tag suspect">${T('Şüpheli kayıt', 'Suspicious record')}</span>` : ''}</td></tr>`).join('');
    const f = R.longest_fault, a = R.longest_any;
    const fDate = new Date(f.date + 'T12:00:00').toLocaleDateString(loc(), { day: 'numeric', month: 'long', year: 'numeric' });
    $('xaRecordsBody').innerHTML = `
      <div class="xa-grid-2-even" style="margin-bottom:12px">
        <div class="xa-headline">${T('Arızadan kaynaklanan en uzun elektrik kesintisi', 'Longest electricity outage caused by a fault')}
          <span class="big">${esc(f.district)}: ${fmt(f.hours, 1)} ${T('saat', 'hours')}</span>${esc(fDate)} · ${esc(f.reason)}</div>
        <div class="xa-headline">${T('Tüm kayıtlarda en uzun elektrik kesintisi', 'Longest electricity outage in all records')}
          <span class="big">${esc(a.district)}: ${fmt(a.hours, 1)} ${T('saat', 'hours')}</span>${T('Planlı bir yıkım kesintisi; arıza değil. İlk 5 kaydın hepsi planlı ya da nedeni girilmemiş.', 'A planned demolition cut, not a fault. All top 5 records are planned or have no reason entered.')}</div>
      </div>
      <div class="xa-sub-title">⚡ ${T('En uzun 10 elektrik kesintisi (Oca–Haz 2026)', 'Ten longest electricity outages (Jan–Jun 2026)')}</div>
      <div class="table-scroll"><table><thead><tr><th>#</th><th>${T('İlçe', 'District')}</th><th>${T('Yaka', 'Side')}</th><th>${T('Tarih', 'Date')}</th><th class="num">${T('Saat', 'Hours')}</th><th class="num">${T('Abone', 'Subscribers')}</th><th>${T('Tür', 'Type')}</th><th>${T('Kayıttaki neden', 'Recorded reason')}</th></tr></thead><tbody>${elRows}</tbody></table></div>
      <div class="xa-sub-title">💧 ${T('En uzun 10 su kesintisi (May 2022–Şub 2024)', 'Ten longest water outages (May 2022–Feb 2024)')}</div>
      <div class="table-scroll"><table><thead><tr><th>#</th><th>${T('İlçe', 'District')}</th><th>${T('Tarih', 'Date')}</th><th class="num">${T('Saat', 'Hours')}</th><th>${T('Kayıttaki neden', 'Recorded reason')}</th></tr></thead><tbody>${suRows}</tbody></table></div>
      <div class="xa-note">${T('13 günü aşan Eyüpsultan kaydı diğer tüm kayıtlardan çok uzun; büyük ihtimalle veri giriş hatası. Bu kayıt yük hesaplarına katılmadı (48 saat kuralı).', 'The Eyüpsultan record of more than 13 days is far longer than all others and is probably a data entry error. It is left out of the burden figures (48 hour rule).')}</div>`;
  }

  // ---------------------------------------------------------------- 4. water causes
  function renderCauses() {
    const W = XA.data.water_causes, pal = palette();
    const tot = W.groups.map((_, gi) => W.counts.reduce((s, row) => s + row[gi], 0));
    const shareP = W.counts.map(row => row.map((v, gi) => v / tot[gi] * 100));
    const colors = ['#F59E0B', '#0EA5E9', '#7C3AED', isDark() ? '#64748B' : '#CBD5E1', '#14B8A6'];
    if (XA.charts.causes) XA.charts.causes.destroy();
    XA.charts.causes = new Chart($('xaCausesChart'), {
      type: 'bar',
      data: { labels: W.groups.map(sesLbl),
        datasets: W.causes.map((c, ci) => ({ label: causeLbl(c), data: shareP[ci], backgroundColor: colors[ci % colors.length], borderColor: isDark() ? '#1B232E' : '#FFFFFF', borderWidth: 1.5 })) },
      options: { indexAxis: 'y', responsive: true, maintainAspectRatio: false,
        plugins: { legend: { position: 'bottom', labels: { color: pal.fontColor, boxWidth: 12, font: { size: 11 } } },
          tooltip: { callbacks: { label: c => `${c.dataset.label}: ${pct(c.parsed.x, 1)}` } } },
        scales: { x: { stacked: true, max: 100, grid: { color: pal.grid }, ticks: { color: pal.tickX, callback: v => pct(v, 0) } },
          y: { stacked: true, grid: { display: false }, ticks: { color: pal.tickY } } } }
    });
    const rows = W.causes.map((c, ci) => {
      return `<tr><td>${esc(causeLbl(c))}</td>${W.groups.map((_, gi) => `<td class="num">${pct(shareP[ci][gi], 1)}</td>`).join('')}</tr>`;
    }).join('');
    const ix = name => W.causes.indexOf(name);
    const lo = 0, hi = W.groups.length - 1;
    const pipe = ix('Network pipe failure'), press = ix('Low pressure'), works = ix('Network works and valves');
    $('xaCausesBody').innerHTML = `
      <div class="table-scroll" style="margin-top:10px"><table><thead><tr><th>${T('Neden grubu', 'Cause group')}</th>${W.groups.map(g => `<th class="num">${esc(sesLbl(g))}</th>`).join('')}</tr></thead><tbody>${rows}</tbody></table></div>
      <div class="xa-note">${T('Sadece paylar gösterilir; istatistiksel test yapılmadı.', 'Shares only; no statistical test.')}</div>
      <div class="xa-result">${T(
        `<b>Özet:</b> Şebeke hattı arızası her SES grubunda su kesintilerinin büyük kısmı (${pct(shareP[pipe][lo], 1)} ile ${pct(shareP[pipe][hi], 1)} arası). Düşük SES grubunda basınç düşüklüğü (${pct(shareP[press][lo], 1)} / ${pct(shareP[press][hi], 1)}) ve şebeke çalışması (${pct(shareP[works][lo], 1)} / ${pct(shareP[works][hi], 1)}) payı biraz daha yüksek. Farklar küçük.`,
        `<b>Summary:</b> Network pipe failures are most water outages in every SES group (${pct(shareP[pipe][lo], 1)} to ${pct(shareP[pipe][hi], 1)}). The low-SES group has a slightly higher share of low pressure (${pct(shareP[press][lo], 1)} vs ${pct(shareP[press][hi], 1)}) and network works (${pct(shareP[works][lo], 1)} vs ${pct(shareP[works][hi], 1)}). The differences are small.`)}</div>`;
  }

  // ---------------------------------------------------------------- 5. residuals
  function renderResid() {
    const R = XA.data.residuals, simple = XA.residMode === 'simple', pal = palette();
    $('xaResidSimple').classList.toggle('active', simple);
    $('xaResidSide').classList.toggle('active', !simple);
    const key = simple ? 'resid_simple' : 'resid_side';
    const rows = [...XA.data.districts].sort((a, b) => b[key] - a[key]);
    const nEuTop10 = rows.slice(0, 10).filter(d => d.side === 'Europe').length;
    if (XA.charts.resid) XA.charts.resid.destroy();
    XA.charts.resid = new Chart($('xaResidChart'), {
      type: 'bar',
      data: { labels: rows.map(d => d.district),
        datasets: [{ data: rows.map(d => d[key]), backgroundColor: rows.map(d => d.side === 'Europe' ? COL.eu : COL.as), borderRadius: 3 }] },
      options: { indexAxis: 'y', responsive: true, maintainAspectRatio: false,
        plugins: { legend: { display: false },
          tooltip: { callbacks: { label: c => { const d = rows[c.dataIndex];
            return [`${T('Artık', 'Residual')}: ${c.parsed.x > 0 ? '+' : ''}${fmt(c.parsed.x, 0)} ${T('dk', 'min')}`, `${T('Gerçek medyan', 'Observed median')}: ${fmt(d.el_median_duration_min, 0)} ${T('dk', 'min')}`, `${sideLbl(d.side)} · SES ${fmt(d.ses_2023_score)}`]; } } } },
        scales: { x: { grid: { color: pal.grid }, ticks: { color: pal.tickX }, title: { display: true, text: T('Artık = gerçek − beklenen medyan süre (dk)', 'Residual = observed − expected median duration (min)'), color: pal.tickX, font: { size: 11 } } },
          y: { grid: { display: false }, ticks: { color: pal.tickY, font: { size: 10.5 }, autoSkip: false } } } }
    });
    const eq = simple
      ? T(`Model: beklenen süre = ${fmt(R.simple.intercept, 1)} ${R.simple.slope < 0 ? '−' : '+'} ${fmt(Math.abs(R.simple.slope), 2)} × SES · R² = ${fmt(R.simple.r2, 2)}`,
          `Model: expected duration = ${fmt(R.simple.intercept, 1)} ${R.simple.slope < 0 ? '−' : '+'} ${fmt(Math.abs(R.simple.slope), 2)} × SES · R² = ${fmt(R.simple.r2, 2)}`)
      : T(`Model: beklenen süre = ${fmt(R.side.intercept, 1)} + ${fmt(R.side.ses, 2)} × SES ${R.side.asia < 0 ? '−' : '+'} ${fmt(Math.abs(R.side.asia), 1)} × (Asya yakası) · R² = ${fmt(R.side.r2, 2)}`,
          `Model: expected duration = ${fmt(R.side.intercept, 1)} + ${fmt(R.side.ses, 2)} × SES ${R.side.asia < 0 ? '−' : '+'} ${fmt(Math.abs(R.side.asia), 1)} × (Asian side) · R² = ${fmt(R.side.r2, 2)}`);
    const top5 = rows.slice(0, 5).map(d => d.district).join(', ');
    const msg = simple
      ? T(`SES tek başına farkların sadece <b>${pct(R.simple.r2 * 100, 0)}</b> kadarını açıklıyor. Beklenenden en kötü 10 ilçeden <b>${nEuTop10}</b> tanesi Avrupa yakasında: belirleyici olan dağıtım şirketi, SES değil.`,
          `SES alone explains only <b>${fmt(R.simple.r2 * 100, 0)}%</b> of the differences. <b>${nEuTop10}</b> of the 10 worst-than-expected districts are on the European side: the main driver is the distribution company, not SES.`)
      : T(`Şirket farkı modele eklenince bile en kötüler: <b>${esc(top5)}</b>. Bu ilçeler kendi şirketinin ortalamasına göre de uzun kesinti yaşıyor.`,
          `Even after adding the company difference, the worst are: <b>${esc(top5)}</b>. These districts have long outages even compared with their own company.`);
    $('xaResidHead').innerHTML = `<div class="xa-formula" style="margin:0 0 8px">${esc(eq)}</div>
      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:6px">${sideTag('Europe')}${sideTag('Asia')}</div>
      <div class="xa-result" style="margin:0 0 10px">${msg}</div>`;
  }

  // ---------------------------------------------------------------- 6. side-by-side maps
  function renderSideMaps() {
    const unitDur = T('dk', 'min');
    drawChoropleth('xaMapSes', r => r.ses_2023_score, BREAKS.ses, RAMP.ses,
      r => `<b>${esc(r.district)}</b><br>SES-2023: <b>${fmt(r.ses_2023_score)}</b> (${esc(sesLbl(r.ses_group))})<br>${T('Medyan süre', 'Median duration')}: ${fmt(r.el_median_duration_min, 1)} ${unitDur}`);
    drawChoropleth('xaMapDur', r => r.el_median_duration_min, BREAKS.dur, RAMP.dur,
      r => `<b>${esc(r.district)}</b> · ${esc(sideLbl(r.side))}<br>${T('Medyan süre', 'Median duration')}: <b>${fmt(r.el_median_duration_min, 1)} ${unitDur}</b><br>SES-2023: ${fmt(r.ses_2023_score)}`);
    setLegend('xaMapSes', T('SES-2023 skoru', 'SES-2023 score'), BREAKS.ses, RAMP.ses, 0);
    setLegend('xaMapDur', T('Medyan süre (dk)', 'Median duration (min)'), BREAKS.dur, RAMP.dur, 0);
    $('xaMapSesTitle').textContent = T('TÜİK SES-2023 Skoru (koyu = yüksek statü)', 'TÜİK SES-2023 Score (darker = higher status)');
    $('xaMapDurTitle').textContent = T('Elektrik Medyan Kesinti Süresi (koyu = uzun)', 'Electricity Median Outage Duration (darker = longer)');
    $('xaMapsNote').textContent = T('İki harita birlikte hareket eder. Avrupa yakasının batısında (Avcılar, Beylikdüzü, Küçükçekmece) kesintiler uzun, Anadolu yakasında kısa; bu fark SES haritasındaki düzene birebir uymuyor.',
      'Both maps move together. Outages are long in the western European side (Avcılar, Beylikdüzü, Küçükçekmece) and short on the Asian side; this pattern does not match the SES map one to one.');
    syncMaps();
  }

  function syncMaps() {
    const a = XA.maps.xaMapSes, b = XA.maps.xaMapDur;
    if (!a || !b || a._xaSynced) return;
    let lock = false;
    const link = (src, dst) => src.on('move', () => { if (lock || !src._xaFitted || !dst._xaFitted) return; lock = true; dst.setView(src.getCenter(), src.getZoom(), { animate: false }); lock = false; });
    link(a, b); link(b, a);
    a._xaSynced = true;
  }

  // ---------------------------------------------------------------- 7. priority
  function renderPriority() {
    const P = XA.data.priority;
    const col = (title, who, list, burdenKey, burdenUnit, digits) => {
      const items = list.slice(0, 5).map((d, i) => `
        <div class="xa-prio-item">
          <span class="xa-prio-rank">${i + 1}</span>
          <div><div class="xa-prio-name">${esc(d.district)}</div>
            <div class="xa-prio-meta">${T('Nüfus', 'Population')} ${fmt(d.population_2025)} · SES ${fmt(d.ses_2023_score)} · ${T('yük', 'burden')} ${fmt(d[burdenKey], digits)} ${esc(burdenUnit)}</div>
            <div class="xa-prio-bar"><span style="width:${Math.max(4, d.priority_score)}%"></span></div></div>
          <div class="xa-prio-score">${fmt(d.priority_score, 1)}</div>
        </div>`).join('');
      const full = list.map((d, i) => `<tr><td>${i + 1}</td><td>${esc(d.district)}</td><td class="num">${fmt(d.ses_2023_score)}</td><td class="num">${fmt(d.low_ses_rank, 0)}</td><td class="num">${fmt(d.burden_rank, 0)}</td><td class="num">${fmt(d.population_rank, 0)}</td><td class="num">${fmt(d.priority_score, 1)}</td></tr>`).join('');
      return `<div class="xa-prio-col"><h4>${title}</h4><div class="who">${who}</div>${items}
        <details><summary>${T('Tüm sıralamayı göster', 'Show full ranking')} (${list.length})</summary>
          <div class="table-scroll"><table><thead><tr><th>#</th><th>${T('İlçe', 'District')}</th><th class="num">SES</th><th class="num">${T('Düşük SES', 'Low SES')}</th><th class="num">${T('Yük', 'Burden')}</th><th class="num">${T('Nüfus', 'Population')}</th><th class="num">${T('Puan', 'Score')}</th></tr></thead><tbody>${full}</tbody></table></div>
        </details></div>`;
    };
    const elU = T('abone-saat/100k/ay', 'sub-h/100k/mo'), suU = T('saat/100k/ay', 'h/100k/mo');
    $('xaPriorityBody').innerHTML = `
      <div class="xa-grid-3">
        ${col('⚡ BEDAŞ (CK Boğaziçi)', T('Avrupa yakası elektrik · 25 ilçe', 'European side electricity · 25 districts'), P.ck_bogazici, 'el_burden_per_100k_month', elU, 0)}
        ${col('⚡ AYEDAŞ', T('Asya yakası elektrik · 14 ilçe', 'Asian side electricity · 14 districts'), P.ayedas, 'el_burden_per_100k_month', elU, 0)}
        ${col('💧 İSKİ', T('Su · 39 ilçe', 'Water · 39 districts'), P.iski, 'su_hours_per_100k_month', suU, 1)}
      </div>
      <div class="xa-formula">${T(
        '<b>Kural:</b> Öncelik puanı = (düşük SES sırası + kesinti yükü sırası + nüfus sırası) / 3. Üçü de 0–100 arası yüzdelik sıradır ve eşit ağırlıklıdır. Nüfusu fazla olan ilçe öne çıkar, çünkü aynı yatırım daha çok kişiye ulaşır. SES İstanbul\'un 39 ilçesine göre, kesinti yükü ve nüfus kurumun kendi ilçelerine göre sıralanır. Bu bir test değil, şeffaf bir sıralama kuralıdır; ağırlıklar değişirse sıra da değişir.',
        '<b>Rule:</b> Priority score = (low-SES rank + outage burden rank + population rank) / 3. All three are 0–100 percentile ranks with equal weight. Districts with more residents move up, because the same investment reaches more people. SES is ranked among all 39 districts; burden and population among the operator\'s own districts. This is a transparent ranking rule, not a test; other weights would change the order.')}</div>
      <div class="xa-note">${T(
        `Nüfus eklenince ${esc(P.ck_bogazici[0].district)} (BEDAŞ), ${esc(P.ayedas[0].district)} (AYEDAŞ) ve ${esc(P.iski[0].district)} (İSKİ) ilk sıraya çıkıyor. ${esc(P.ayedas[0].district)}'in SES skoru yüksek, ama nüfusu büyük ve kesinti yükü ağır olduğu için AYEDAŞ'ta ilk sırada. Kişi başına yükü çok ağır olan küçük ilçeler (Silivri, Çatalca, Şile) ise geriye düşüyor.`,
        `With population added, ${esc(P.ck_bogazici[0].district)} (BEDAŞ), ${esc(P.ayedas[0].district)} (AYEDAŞ) and ${esc(P.iski[0].district)} (İSKİ) move to first place. ${esc(P.ayedas[0].district)} has a high SES score but ranks first for AYEDAŞ because of its large population and heavy burden. Small districts with a very heavy burden per resident (Silivri, Çatalca, Şile) move down.`)}</div>`;
  }

  // ---------------------------------------------------------------- notes & static texts
  function renderNotes() {
    const B = XA.data.burden, R = XA.data.residuals, W = XA.data.water_causes;
    const items = lang() === 'en' ? [
      `<b>Outage burden:</b> low-SES districts lose clearly more subscriber-hours per resident (Spearman ρ = ${fmt(B.spearman.all.rho, 2)}, p ${pFmt(B.spearman.all.p)}). A subscriber is a household or business, so districts with many shops, offices or summer houses (Fatih, Beyoğlu, Beşiktaş, Silivri, Çatalca, Şile) get a higher value per resident.`,
      `<b>Timing:</b> most outages start in working hours, which fits planned work; the hour table is a simple count, not a test.`,
      `<b>Records:</b> the longest records are planned cuts or have no reason entered; the longest fault was ${esc(XA.data.records.longest_fault.district)} (${fmt(XA.data.records.longest_fault.hours, 1)} h).`,
      `<b>Water causes:</b> network pipe failures dominate in every SES group; the differences between groups are small and are shown as shares only.`,
      `<b>Residuals:</b> SES explains only ${fmt(R.simple.r2 * 100, 0)}% of median duration; with the company side the model explains ${fmt(R.side.r2 * 100, 0)}%.`,
      `<b>Different periods:</b> electricity (Jan–Jun 2026), water (May 2022–Feb 2024) and SES (2023) are from different years, so we compare stable district patterns.`
    ] : [
      `<b>Kesinti yükü:</b> Düşük SES'li ilçeler kişi başına açıkça daha fazla abone-saat kaybediyor (Spearman ρ = ${fmt(B.spearman.all.rho, 2)}, p ${pFmt(B.spearman.all.p)}). Abone bir hane ya da işyeri olduğu için dükkânı, ofisi ya da yazlığı çok olan ilçelerde (Fatih, Beyoğlu, Beşiktaş, Silivri, Çatalca, Şile) kişi başına değer biraz şişer.`,
      `<b>Zamanlama:</b> Kesintilerin çoğu mesai saatinde başlıyor; bu planlı çalışmalara uyuyor. Saat tablosu basit bir sayımdır, test değildir.`,
      `<b>Rekorlar:</b> En uzun kayıtlar planlı kesintiler ya da nedeni girilmemiş kayıtlar; arıza kaynaklı en uzun kesinti ${esc(XA.data.records.longest_fault.district)} (${fmt(XA.data.records.longest_fault.hours, 1)} saat).`,
      `<b>Su nedenleri:</b> Şebeke hattı arızası her SES grubunda baskın; gruplar arasındaki farklar küçük ve sadece pay olarak gösteriliyor.`,
      `<b>Artıklar:</b> SES medyan süredeki farkların sadece ${pct(R.simple.r2 * 100, 0)} kadarını açıklıyor; şirket (yaka) eklenince model ${pct(R.side.r2 * 100, 0)} kadarını açıklıyor.`,
      `<b>Farklı dönemler:</b> Elektrik (Oca–Haz 2026), su (May 2022–Şub 2024) ve SES (2023) farklı yıllardan geliyor; bu yüzden kalıcı ilçe örüntülerini karşılaştırıyoruz.`
    ];
    $('xaNotesBody').innerHTML = `<ul>${items.map(i => `<li>${i}</li>`).join('')}</ul>`;
  }

  function applyStaticTexts() {
    const set = (id, tr, en) => { const el = $(id); if (el) el.textContent = T(tr, en); };
    set('tabBtn5', '5. Ek Analizler', '5. Extra Analyses');
    set('xaIntroTitle', 'Ek Analizler: Kesinti Yükü, Zamanlama, Rekorlar, Nedenler, Artıklar ve Öncelikler', 'Extra Analyses: Burden, Timing, Records, Causes, Residuals and Priorities');
    set('xaIntroText', 'Bu sekme, analiz notebook\'unun 10. bölümündeki yedi ek analizi gösterir. Yükler diğer sekmelerle aynı birimde, yani 100.000 kişi başına aylık olarak verilir. 48 saatten uzun tek kesintiler yük hesaplarına katılmaz, rekor tablosunda ayrıca gösterilir.',
      'This tab shows the seven extra analyses from Section 10 of the analysis notebook. Burdens use the same unit as the other tabs: per 100,000 residents per month. Single outages longer than 48 hours are left out of the burden figures and shown separately in the records table.');
    set('xaH1', '1. Kişi-Saat Kaybı: İlçe Bazında Toplam Mağduriyet Yükü (SAIDI/SAIFI benzeri)', '1. Subscriber-Hours Lost: Total Outage Burden by District (SAIDI/SAIFI-like)');
    set('xaH2', '2. Ne Zaman Kesiliyor? Saatlik ve Aylık Pratik Tablo', '2. When Do Outages Happen? Hourly and Monthly Tables');
    set('xaH3', '3. Rekor Kesintiler: En Uzun Tek Seferlik Kesintiler', '3. Record Outages: Longest Single Outages');
    set('xaH4', '4. Su Kesintisi Nedenleri & SES Grupları', '4. Water Outage Causes & SES Groups');
    set('xaH5', '5. Artık Analizi: SES\'e Göre Beklenenden Kötü İlçeler', '5. Residual Analysis: Districts Worse Than Their SES Predicts');
    set('xaH6', '6. İstanbul Haritası: SES-2023 ve Elektrik Medyan Kesinti Süresi Yan Yana', '6. Istanbul Map: SES-2023 and Electricity Median Outage Duration Side by Side');
    set('xaH7', '7. Yarın Sabah İlk Nereye Yatırım Yapılmalı? Öncelikli Müdahale Listesi', '7. Where to Invest First Tomorrow Morning? Priority Intervention List');
    set('xaH8', 'Yorumlarken Dikkat', 'Read With Care');
    set('xaBurdenEl', '⚡ Elektrik', '⚡ Electricity'); set('xaBurdenSu', '💧 Su', '💧 Water');
    set('xaTimingEl', '⚡ Elektrik', '⚡ Electricity'); set('xaTimingSu', '💧 Su', '💧 Water');
    set('xaResidSimple', 'Sadece SES', 'SES only'); set('xaResidSide', 'SES + Yaka', 'SES + Side');
    const jump = $('xaJump');
    if (jump) {
      const labels = lang() === 'en'
        ? ['1. Subscriber-Hours', '2. When?', '3. Records', '4. Water Causes', '5. Residuals', '6. SES vs Duration Map', '7. Priority List']
        : ['1. Kişi-Saat Kaybı', '2. Ne Zaman Kesiliyor?', '3. Rekor Kesintiler', '4. Su Nedenleri', '5. Artık Analizi', '6. SES vs Süre Haritası', '7. Öncelik Listesi'];
      jump.querySelectorAll('a').forEach((a, i) => { a.textContent = labels[i]; });
    }
  }

  // ---------------------------------------------------------------- orchestration
  function renderAll(first) {
    applyStaticTexts();
    if (!XA.ready) return;
    renderBurden();
    renderTiming();
    renderRecords();
    renderCauses();
    renderResid();
    renderSideMaps();
    renderPriority();
    renderNotes();
    if (first) { setTimeout(invalidateMaps, 60); setTimeout(invalidateMaps, 400); }
  }

  function invalidateMaps() {
    Object.entries(XA.maps).forEach(([id, m]) => {
      m.invalidateSize();
      if (!m._xaFitted && XA.layers[id] && m.getSize().x > 50) { m.fitBounds(XA.layers[id].getBounds(), { padding: [4, 4] }); m._xaFitted = true; }
    });
  }

  function isVisible() { const v = $('extraView'); return v && v.classList.contains('active'); }

  function bind() {
    registerInfo();
    applyStaticTexts();
    const tab = $('tabBtn5');
    if (tab) tab.addEventListener('click', () => { if (!XA.ready) ensureLoaded(); else setTimeout(invalidateMaps, 80); });
    $('xaBurdenEl').addEventListener('click', () => { XA.burdenMode = 'el'; if (XA.ready) renderBurden(); });
    $('xaBurdenSu').addEventListener('click', () => { XA.burdenMode = 'su'; if (XA.ready) renderBurden(); });
    $('xaTimingEl').addEventListener('click', () => { XA.timingMode = 'el'; if (XA.ready) renderTiming(); });
    $('xaTimingSu').addEventListener('click', () => { XA.timingMode = 'su'; if (XA.ready) renderTiming(); });
    $('xaResidSimple').addEventListener('click', () => { XA.residMode = 'simple'; if (XA.ready) renderResid(); });
    $('xaResidSide').addEventListener('click', () => { XA.residMode = 'side'; if (XA.ready) renderResid(); });
    // app.js changes language and theme; redraw this tab after it has finished.
    const lt = $('langToggle');
    if (lt) lt.addEventListener('click', () => setTimeout(() => { applyStaticTexts(); if (XA.ready) renderAll(false); }, 0));
    const th = $('themeToggle');
    if (th) th.addEventListener('click', () => setTimeout(() => { if (XA.ready) { refreshTiles(); renderAll(false); } }, 0));
    // Jump links scroll smoothly inside the page
    document.querySelectorAll('#xaJump a').forEach(a => a.addEventListener('click', e => {
      const t = document.querySelector(a.getAttribute('href'));
      if (t) { e.preventDefault(); t.scrollIntoView({ behavior: 'smooth', block: 'start' }); }
    }));
    if (isVisible()) ensureLoaded();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', bind);
  else bind();
})();
