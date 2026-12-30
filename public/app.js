/* İstanbul Altyapı Kesintileri & SES-2023 Analiz Portalı (VBA111E) */

let APP_DATA = null;
let GEOJSON_DATA = null;
let WATER_PINS_ALL = null;
let LIVE_DATA = null;

let DISTRICT_MAP = {};
let STAT_BY_KEY = {};
let SELECTED_DISTRICT = 'Kadıköy';
let CURRENT_LAYER = 'ses_2023_score';
let SES_SCALE_MODE = 'tuik'; // 'tuik' | 'detail'
let EXCLUDE_ZERO_EL = false;
let EL_CHART_MODE = 'count';
let EL_DETAIL_MODE = 'neden';
let SU_CHART_MODE = 'count';
let SU_DETAIL_MODE = 'mahalle';
let LANG = 'en'; // default language: English (TR button switches)
let THEME = document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light';
let FIGS_RENDERED = false;

let MAHALLE_DRILL_ENABLED = true;
let IN_MAHALLE_VIEW = false;
let MAHALLE_METRIC = 'count'; // 'count' | 'hours'
let SHOW_EXACT_PINS = false;
let SHOW_ALL_CITY_PINS = false;
const MAHALLE_GEO_CACHE = {};

let map = null;
let geoLayer = null;
let labelsLayer = null;
let legendControl = null;
let mahalleLayer = null;
let mahalleLabelsLayer = null;
let pinsLayer = null;

let elChartInst = null;
let elDetailInst = null;
let suChartInst = null;
let suDetailInst = null;

let LIVE_CAT_FILTER = 'all';
let LIVE_TYPE_FILTER = 'all';
let toastTimer = null;

let activeInfoBtn = null;
let infoPinned = false;
let infoHideTimer = null;

const DISTRICT_CENTROIDS = {
  "Adalar": [40.874, 29.128], "Arnavutköy": [41.185, 28.741], "Ataşehir": [40.983, 29.124],
  "Avcılar": [40.980, 28.721], "Bağcılar": [41.039, 28.856], "Bahçelievler": [41.002, 28.859],
  "Bakırköy": [40.980, 28.872], "Başakşehir": [41.093, 28.802], "Bayrampaşa": [41.045, 28.911],
  "Beşiktaş": [41.043, 29.009], "Beykoz": [41.123, 29.092], "Beylikdüzü": [41.001, 28.641],
  "Beyoğlu": [41.036, 28.977], "Büyükçekmece": [41.020, 28.585], "Çatalca": [41.143, 28.461],
  "Çekmeköy": [41.036, 29.175], "Esenler": [41.043, 28.876], "Esenyurt": [41.034, 28.680],
  "Eyüpsultan": [41.048, 28.934], "Fatih": [41.018, 28.949], "Gaziosmanpaşa": [41.066, 28.912],
  "Güngören": [41.019, 28.881], "Kadıköy": [40.990, 29.029], "Kağıthane": [41.081, 28.972],
  "Kartal": [40.899, 29.190], "Küçükçekmece": [41.004, 28.781], "Maltepe": [40.935, 29.155],
  "Pendik": [40.878, 29.258], "Sancaktepe": [41.002, 29.231], "Sarıyer": [41.166, 29.050],
  "Silivri": [41.074, 28.246], "Sultanbeyli": [40.966, 29.266], "Sultangazi": [41.106, 28.867],
  "Şile": [41.175, 29.613], "Şişli": [41.060, 28.987], "Tuzla": [40.842, 29.300],
  "Ümraniye": [41.022, 29.116], "Üsküdar": [41.026, 29.015], "Zeytinburnu": [40.994, 28.904]
};

// ==================== BILINGUAL 3-LINE (i) POPOVER CATALOG ====================

const INFO_CATALOG = {
  map_layers: {
    tr: {
      title: 'İlçe Haritası & Katman Seçici',
      what: 'İstanbul\'un 39 ilçesini gerçek idari/kıyı sınır poligonlarıyla seçilen sosyoekonomik veya altyapı göstergesine göre renklendirir.',
      how: 'İlçeye tıklayarak sağ paneli güncelleyin; Su katmanlarında ilçeye tıkladığınızda gerçek mahalle sınırları ve sokak pinleri açılır.',
      src: 'TÜİK SES-2023 & SEGE-2022 (n=39 ilçe) • BEDAŞ/AYEDAŞ Oca–Haz 2026 (62.822 kayıt) • İSKİ May 2022–Şub 2024 (11.913 kayıt).'
    },
    en: {
      title: 'District Map & Layer Selector',
      what: 'Colors all 39 Istanbul districts using real administrative/coastal polygons by socioeconomic or outage metrics.',
      how: 'Click any district to update the right panel; in Water layers, clicking a district opens real neighborhood polygons and street pins.',
      src: 'TÜİK SES-2023 & SEGE-2022 (n=39) • BEDAŞ/AYEDAŞ Jan–Jun 2026 (62,822 records) • İSKİ May 2022–Feb 2024 (11,913 records).'
    }
  },
  el_weekly: {
    tr: {
      title: 'Haftalık Elektrik Kesintileri',
      what: 'Seçili ilçedeki elektrik kesintilerinin 26 haftalık zaman serisini gösterir.',
      how: 'Yatay eksen haftaları (H01–H26), dikey eksen seçime göre kesinti sayısını, toplam saati veya medyan dakikayı gösterir.',
      src: 'BEDAŞ & AYEDAŞ • Oca–Haz 2026 (26 hafta; İstanbul geneli 62.822 toplam / 61.938 >0-dk kayıt).'
    },
    en: {
      title: 'Weekly Electricity Outages',
      what: 'Displays the 26-week electricity outage time series for the selected district.',
      how: 'X-axis shows weeks (W01–W26); Y-axis switches between outage count, total hours, or median duration (min).',
      src: 'BEDAŞ & AYEDAŞ • Jan–Jun 2026 (26 weeks; 62,822 total / 61,938 >0-min citywide records).'
    }
  },
  el_detail: {
    tr: {
      title: 'Elektrik Kesinti Nedenleri & Saatlik Profil',
      what: 'Seçili ilçede en sık görülen ilk 8 kesinti nedenini veya günün 24 saatine (00–23) göre başlangıç dağılımını gösterir.',
      how: 'Nedenler modunda yatay çubuklar olay sayısını; Saatlik modda dikey çubuklar her saat dilimindeki kesinti adedini verir.',
      src: 'BEDAŞ & AYEDAŞ • Oca–Haz 2026 (39 ilçe × 8 neden = 312 satır; 39 ilçe × 24 saat = 936 satır).'
    },
    en: {
      title: 'Electricity Causes & Hourly Profile',
      what: 'Shows the top 8 outage causes or the 24-hour (00–23) start-time distribution for the selected district.',
      how: 'In Causes mode horizontal bars show event counts; in Hourly mode vertical bars show outages per hour of day.',
      src: 'BEDAŞ & AYEDAŞ • Jan–Jun 2026 (39 districts × 8 causes; 39 districts × 24 hours).'
    }
  },
  su_monthly: {
    tr: {
      title: 'Aylık Su Kesintileri',
      what: 'Seçili ilçedeki İSKİ su kesintilerinin 22 aylık eğilimini çizgi grafikle sunar.',
      how: 'Yatay eksen ayları (2022-05 – 2024-02), dikey eksen aylık kesinti sayısını, toplam saati veya medyan dakikayı gösterir.',
      src: 'İSKİ Arıza/Kesinti Kayıtları • May 2022–Şub 2024 (39 ilçe × 22 ay = 858 satır, toplam 11.913 su kesintisi).'
    },
    en: {
      title: 'Monthly Water Outages',
      what: 'Plots the 22-month İSKİ water outage trend for the selected district.',
      how: 'X-axis spans months (2022-05 to 2024-02); Y-axis toggles between count, total hours, and median minutes.',
      src: 'İSKİ Outage Records • May 2022–Feb 2024 (39 districts × 22 months = 858 rows, 11,913 total outages).'
    }
  },
  su_detail: {
    tr: {
      title: 'Su Kesintisi Mahalle Dağılımı',
      what: 'Seçili ilçede en çok su kesintisi yaşayan ilk 10 mahalleyi sıralar.',
      how: 'Yatay çubuk uzunluğu ilgili mahallede kaydedilen toplam su kesintisi sayısını ifade eder.',
      src: 'İSKİ • May 2022–Şub 2024 (İstanbul genelinde 967 benzersiz ilçe-mahalle kaydı, 11.913 kesinti).'
    },
    en: {
      title: 'Water Outages by Neighborhood',
      what: 'Ranks the top 10 neighborhoods with the highest water outage counts in the selected district.',
      how: 'Horizontal bar length represents the cumulative number of recorded water outages in each neighborhood.',
      src: 'İSKİ • May 2022–Feb 2024 (967 unique district-neighborhood records across 11,913 outages).'
    }
  },
  fig1: {
    tr: {
      title: 'SES-2023 vs. Elektrik Medyan Süre (Yaka Ayrımı)',
      what: 'İlçelerin sosyoekonomik skoru ile medyan elektrik kesinti süresi arasındaki ilişkiyi Avrupa (BEDAŞ) ve Asya (AYEDAŞ) ayrımında gösterir.',
      how: 'X ekseni TÜİK SES-2023 puanı, Y ekseni medyan kesinti süresidir (dk); kesikli/düz çizgiler her yakanın doğrusal eğilimini gösterir.',
      src: 'TÜİK SES-2023 & BEDAŞ (n=25) / AYEDAŞ (n=14) • Oca–Haz 2026 (Toplam n=39 ilçe, Spearman ρ ve yaka medyanları).'
    },
    en: {
      title: 'SES-2023 vs. Electricity Median Duration by Side',
      what: 'Compares district socioeconomic score against median electricity outage duration across Europe (BEDAŞ) and Asia (AYEDAŞ).',
      how: 'X-axis is TÜİK SES-2023 score, Y-axis is median duration (min); trend lines show OLS slopes per distribution company.',
      src: 'TÜİK SES-2023 & BEDAŞ (n=25) / AYEDAŞ (n=14) • Jan–Jun 2026 (n=39 districts, Spearman ρ & side medians).'
    }
  },
  fig2: {
    tr: {
      title: 'SES-2023 Dilimlerine Göre Kesinti Süreleri',
      what: '39 ilçeyi SES puanına göre Düşük, Orta ve Yüksek (13\'er ilçe) gruplara ayırarak elektrik ve su medyan süre dağılımlarını kıyaslar.',
      how: 'Kutu ortası medyanı, kutu sınırları çeyrekler açıklığını (IQR), noktalar ise her bir ilçenin gerçek değerini gösterir.',
      src: 'TÜİK SES-2023 (3 × 13 = 39 ilçe) • Elektrik Oca–Haz 2026 & Su May 2022–Şub 2024 (grup medyanları).'
    },
    en: {
      title: 'Outage Durations Across SES-2023 Tertiles',
      what: 'Compares electricity and water median outage durations across Low, Medium, and High SES groups (13 districts each).',
      how: 'Box center marks the group median, box edges show IQR, and overlaid dots represent individual districts.',
      src: 'TÜİK SES-2023 (3 × 13 = 39 districts) • Electricity Jan–Jun 2026 & Water May 2022–Feb 2024 (group medians).'
    }
  },
  fig3: {
    tr: {
      title: 'Nüfusa Göre Aylık Kesinti Sıklığı (Top 15)',
      what: '100.000 kişi başına düşen aylık ortalama elektrik ve su kesintisi oranında ilk 15 ilçeyi yan yana gösterir.',
      how: 'Yatay eksen 100k nüfus başına aylık kesinti adedini verir; renkler Avrupa (kehribar) ve Asya (mavi) yakasını ayırır.',
      src: 'ADNKS 2025 Nüfusu • Elektrik Oca–Haz 2026 (62.822 kayıt) & İSKİ Su May 2022–Şub 2024 (11.913 kayıt, n=39 ilçe).'
    },
    en: {
      title: 'Population-Adjusted Monthly Outage Rate (Top 15)',
      what: 'Ranks the top 15 districts by monthly outages per 100,000 residents for both electricity and water.',
      how: 'X-axis measures monthly events per 100k population; bar colors distinguish European (amber) and Asian (blue) sides.',
      src: 'ADNKS 2025 Population • Electricity Jan–Jun 2026 (62,822) & İSKİ Water May 2022–Feb 2024 (11,913, n=39 districts).'
    }
  },
  fig4: {
    tr: {
      title: '9×9 Spearman Korelasyon Isı Haritası',
      what: 'Sosyoekonomik endeksler, nüfus ve elektrik/su kesinti metrikleri arasındaki tüm ikili sıralama korelasyonlarını özetler.',
      how: 'Hücre değerleri Spearman ρ (-1 ile +1 arası) katsayısıdır; yıldızlar istatistiksel anlamlılığı (* p<0.05, ** p<0.01, *** p<0.001) belirtir.',
      src: 'n=39 İstanbul İlçesi • Korelasyon_Matrisi sekmesi (9×9 = 81 hücre; TÜİK SES-2023, SEGE-2022, BEDAŞ/AYEDAŞ, İSKİ).'
    },
    en: {
      title: '9×9 Spearman Correlation Heatmap',
      what: 'Summarizes pairwise rank correlations across socioeconomic indices, population, and electricity/water metrics.',
      how: 'Cells show Spearman ρ (-1 to +1); asterisks denote significance levels (* p<0.05, ** p<0.01, *** p<0.001).',
      src: 'n=39 Istanbul Districts • Korelasyon_Matrisi sheet (9×9 = 81 cells; TÜİK SES-2023, SEGE-2022, BEDAŞ/AYEDAŞ, İSKİ).'
    }
  },
  cmp_districts: {
    tr: {
      title: 'İki İlçe Yan Yana Kıyaslama',
      what: 'Seçilen iki ilçenin SES-2023, SEGE-2022, nüfus, elektrik ve su kesintisi göstergelerini 8 kartta karşılaştırır.',
      how: 'Üstteki açılır menülerden iki ilçe seçin; 1. sekmedeki 0-dk elektrik filtresi buradaki elektrik sayılarına da yansır.',
      src: 'Ilce_Ozet sekmesi (n=39 ilçe • Elektrik Oca–Haz 2026: 62.822/61.938 kayıt • Su May 2022–Şub 2024: 11.913 kayıt).'
    },
    en: {
      title: 'Side-by-Side District Comparison',
      what: 'Compares two selected districts across 8 cards covering SES-2023, SEGE-2022, population, electricity, and water metrics.',
      how: 'Pick any two districts from the dropdowns; the 0-min electricity toggle in Tab 1 dynamically updates these figures.',
      src: 'Ilce_Ozet sheet (n=39 districts • Electricity Jan–Jun 2026: 62,822/61,938 • Water May 2022–Feb 2024: 11,913).'
    }
  },
  mah_table: {
    tr: {
      title: 'İSKİ 967 Mahalle Arama Tablosu',
      what: 'İstanbul genelindeki 967 mahallenin su kesintisi sayısını, toplam süresini (saat) ve medyan süresini (dk) listeler.',
      how: 'Arama kutusuna ilçe veya mahalle adı yazın; herhangi bir satıra tıkladığınızda harita o ilçeyi Su modunda açar.',
      src: 'Su_Mahalle sekmesi • İSKİ May 2022–Şub 2024 (967 mahalle satırı, toplam 11.913 su kesintisi).'
    },
    en: {
      title: 'İSKİ 967-Neighborhood Search Table',
      what: 'Lists water outage counts, cumulative hours, and median duration (min) across 967 Istanbul neighborhoods.',
      how: 'Type a district or neighborhood to filter instantly; click any row to jump to that district in Water mode on the map.',
      src: 'Su_Mahalle sheet • İSKİ May 2022–Feb 2024 (967 neighborhood rows, 11,913 total water outages).'
    }
  },
  stats_table: {
    tr: {
      title: 'İstatistiksel Testler & Sağlamlık (Robustness)',
      what: 'Çalışmadaki tüm korelasyon, yaka ayrımı, uç değer, düşük nüfus ve alternatif endeks (SEGE-2022) sağlamlık sonuçlarını sunar.',
      how: 'Sağ üst menüden analiz bölümünü filtreleyin; sağ sütun Spearman p<0.05 ise Evet, sadece Pearson anlamlıysa Sadece Pearson yazar.',
      src: 'Istatistik_Ozet sekmesi • 23 korelasyon testi (n=39 ilçe; Pearson r ve Spearman ρ).'
    },
    en: {
      title: 'Statistical & Robustness Tests',
      what: 'Presents all correlation, European/Asian side, outlier-trimmed, low-population and SEGE-2022 robustness results.',
      how: 'Filter by analysis section via the dropdown; the rightmost badge says Yes when Spearman p<0.05 and Pearson only when only Pearson is significant.',
      src: 'Istatistik_Ozet sheet • 23 correlation tests (n=39 districts; Pearson r and Spearman ρ).'
    }
  }
};

// ==================== HELPERS ====================

function num(v) {
  if (typeof v === 'number') return isFinite(v) ? v : 0;
  if (v === null || v === undefined || v === '') return 0;
  let s = String(v).trim().replace(/\s+/g, '');
  if (s.includes('.') && s.includes(',')) {
    s = s.lastIndexOf(',') > s.lastIndexOf('.') ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, '');
  } else if (s.includes(',')) {
    s = s.replace(',', '.');
  }
  const n = Number(s);
  return isFinite(n) ? n : 0;
}

// Shows TÜİK band names and week labels from the data file in English when English is on
function enLabel(s) {
  s = String(s == null ? '' : s);
  if (LANG !== 'en') return s;
  const months = { Oca: 'Jan', Şub: 'Feb', Nis: 'Apr', Haz: 'Jun' };
  return s.replace(/^Çok Yüksek/, 'Very high').replace(/^Yüksek/, 'High').replace(/^Orta/, 'Medium').replace(/^H(\d\d) /, 'W$1 ')
    .replace(/Oca|Şub|Nis|Haz/g, m => months[m]);
}

// English names for the statistics table in tab 3 (the data file keeps them in Turkish)
const STAT_EN = {
  'Genel Korelasyon (n=39, SES-2023)': 'Overall Correlation (n=39, SES-2023)',
  'Robustness: Alternatif Endeks (SEGE-2022)': 'Robustness: Alternative Index (SEGE-2022)',
  'Robustness: Nüfus < 100k Hariç (n=36)': 'Robustness: Population < 100k Excluded (n=36)',
  'Robustness: Uç Değerler Hariç (0 dk & >48s/72s)': 'Robustness: Extreme Values Excluded (0 min & >48h/72h)',
  'Yaka Ayrımı: Asya Yakası — AYEDAŞ (n=14)': 'By Side: Asian Side — AYEDAŞ (n=14)',
  'Yaka Ayrımı: Avrupa Yakası — BEDAŞ (n=25)': 'By Side: European Side — BEDAŞ (n=25)',
  'Elektrik 100k/Ay': 'Electricity 100k/Month',
  'Elektrik Medyan Süre': 'Electricity Median Duration',
  'Elektrik Ort. Süre': 'Electricity Mean Duration',
  'Elektrik: Aylık Kesinti / 100k': 'Electricity: Monthly Outages / 100k',
  'Elektrik: Medyan Süre (dk)': 'Electricity: Median Duration (min)',
  'Elektrik: Ortalama Süre (dk)': 'Electricity: Mean Duration (min)',
  'Elektrik: Toplam Kesinti (Ham)': 'Electricity: Total Outages (Raw)',
  'Su 100k/Ay': 'Water 100k/Month',
  'Su: Aylık Kesinti / 100k': 'Water: Monthly Outages / 100k',
  'Su: Medyan Süre (dk)': 'Water: Median Duration (min)',
  'Su: Ortalama Süre (dk)': 'Water: Mean Duration (min)',
  'Su: Toplam Kesinti (Ham)': 'Water: Total Outages (Raw)',
  'Evet': 'Yes', 'Hayır': 'No', 'Sadece Pearson': 'Pearson only'
};
function statLabel(s) { return LANG === 'en' ? (STAT_EN[s] || s) : s; }

function fillStatSections() {
  const sel = document.getElementById('statSectionFilter');
  const keep = sel.value;
  const sections = [...new Set((APP_DATA.statsSummary || []).map(s => s.Bolum))];
  sel.innerHTML =
    `<option value="">${LANG === 'en' ? 'All Sections' : 'Tüm Bölümler'} (${APP_DATA.statsSummary.length})</option>` +
    sections.map(sec => `<option value="${escHtml(sec)}">${escHtml(statLabel(sec))}</option>`).join('');
  sel.value = keep;
}

function escHtml(s) {
  return String(s || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function fmtNum(v, decimals) {
  const n = num(v);
  const loc = LANG === 'tr' ? 'tr-TR' : 'en-US';
  if (typeof decimals === 'number') {
    return n.toLocaleString(loc, { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
  }
  return n.toLocaleString(loc);
}

function showToast(msg) {
  const el = document.getElementById('toastBox');
  if (!el) return;
  el.textContent = msg;
  el.classList.add('show');
  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 2800);
}

function getLayerDomain(layerKey) {
  if (layerKey === 'su_monthly_per_100k' || layerKey === 'su_median_duration_min') return 'water';
  if (layerKey === 'el_monthly_per_100k' || layerKey === 'el_median_duration_min') return 'electricity';
  return 'ses';
}

function normalizeDistrict(name) {
  if (!name) return '';
  let s = String(name).trim()
    .replace(/İ/g, 'I').replace(/ı/g, 'i')
    .replace(/Ğ/g, 'G').replace(/ğ/g, 'g')
    .replace(/Ü/g, 'U').replace(/ü/g, 'u')
    .replace(/Ş/g, 'S').replace(/ş/g, 's')
    .replace(/Ö/g, 'O').replace(/ö/g, 'o')
    .replace(/Ç/g, 'C').replace(/ç/g, 'c')
    .toUpperCase().replace(/[^A-Z]/g, '');
  if (s === 'EYUP') s = 'EYUPSULTAN';
  if (s === 'BCEKMECE') s = 'BUYUKCEKMECE';
  if (s === 'KCEKMECE') s = 'KUCUKCEKMECE';
  if (s === 'GOPASA') s = 'GAZIOSMANPASA';
  return s;
}

function normalizeMahalleName(name) {
  if (!name) return '';
  let s = String(name).trim()
    .replace(/İ/g, 'I').replace(/ı/g, 'I')
    .replace(/Ğ/g, 'G').replace(/ğ/g, 'G')
    .replace(/Ü/g, 'U').replace(/ü/g, 'U')
    .replace(/Ş/g, 'S').replace(/ş/g, 'S')
    .replace(/Ö/g, 'O').replace(/ö/g, 'O')
    .replace(/Ç/g, 'C').replace(/ç/g, 'C')
    .toUpperCase();
  s = s.replace(/\b(MAHALLESI|MAHALLE|MAH|MH|KOYU|KOY)\b\.?/g, ' ');
  s = s.replace(/\b100\.?\s*YIL\b/g, 'YUZUNCUYIL')
       .replace(/\b75\.?\s*YIL\b/g, 'YETMISBESINCIYIL')
       .replace(/\b50\.?\s*YIL\b/g, 'ELLINCIYIL')
       .replace(/\b19\s*MAYIS\b/g, 'ONDOKUZMAYIS')
       .replace(/\b15\s*TEMMUZ\b/g, 'ONBESTEMMUZ')
       .replace(/\bM\.?\s*AKIF\b/g, 'MEHMETAKIF')
       .replace(/\bM\.?\s*KEMAL\b/g, 'MUSTAFAKEMAL')
       .replace(/\bK\.?\s*KARABEKIR\b/g, 'KAZIMKARABEKIR')
       .replace(/\bF\.?\s*S\.?\s*M\.?\b/g, 'FATIHSULTANMEHMET')
       .replace(/\bG\.?\s*O\.?\s*P\.?\b/g, 'GAZIOSMANPASA');
  return s.replace(/[^A-Z0-9]/g, '');
}

// ==================== (i) FIXED PORTAL INFO POPOVER ====================

function initInfoPopovers() {
  const pop = document.getElementById('infoPopover');
  if (!pop) return;

  document.querySelectorAll('.info-btn').forEach(btn => {
    btn.addEventListener('mouseenter', () => {
      if (infoHideTimer) { clearTimeout(infoHideTimer); infoHideTimer = null; }
      if (!infoPinned) openInfoPopover(btn, false);
    });
    btn.addEventListener('mouseleave', () => {
      if (!infoPinned) {
        infoHideTimer = setTimeout(() => closeInfoPopover(), 150);
      }
    });
    btn.addEventListener('click', e => {
      e.stopPropagation();
      if (activeInfoBtn === btn && infoPinned) {
        closeInfoPopover();
      } else {
        openInfoPopover(btn, true);
      }
    });
  });

  pop.addEventListener('mouseenter', () => {
    if (infoHideTimer) { clearTimeout(infoHideTimer); infoHideTimer = null; }
  });
  pop.addEventListener('mouseleave', () => {
    if (!infoPinned) {
      infoHideTimer = setTimeout(() => closeInfoPopover(), 150);
    }
  });

  document.addEventListener('click', e => {
    if (!pop.classList.contains('open')) return;
    if (pop.contains(e.target) || (activeInfoBtn && activeInfoBtn.contains(e.target))) return;
    closeInfoPopover();
  });

  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') closeInfoPopover();
  });

  window.addEventListener('scroll', () => {
    if (pop.classList.contains('open')) positionInfoPopover();
  }, { passive: true });
  window.addEventListener('resize', () => {
    if (pop.classList.contains('open')) positionInfoPopover();
  });
}

function renderInfoPopoverHtml(key) {
  const entry = INFO_CATALOG[key];
  if (!entry) return '';
  const d = entry[LANG] || entry.tr;
  const tags = LANG === 'en'
    ? ['Shows:', 'How to read:', 'Source:']
    : ['Ne gösterir:', 'Nasıl okunur:', 'Kaynak:'];
  return (
    `<div class="ip-title">${escHtml(d.title)}</div>` +
    `<div class="ip-line"><span class="ip-tag">${tags[0]}</span><span>${escHtml(d.what)}</span></div>` +
    `<div class="ip-line"><span class="ip-tag">${tags[1]}</span><span>${escHtml(d.how)}</span></div>` +
    `<div class="ip-line"><span class="ip-tag">${tags[2]}</span><span>${escHtml(d.src)}</span></div>`
  );
}

function positionInfoPopover() {
  const pop = document.getElementById('infoPopover');
  if (!pop || !activeInfoBtn) return;
  const r = activeInfoBtn.getBoundingClientRect();
  const pw = pop.offsetWidth || 330;
  const ph = pop.offsetHeight || 150;
  const vw = window.innerWidth;
  const vh = window.innerHeight;

  let left = r.left + r.width / 2 - pw / 2;
  left = Math.max(12, Math.min(left, vw - pw - 12));

  let top = r.bottom + 9;
  if (top + ph > vh - 12 && r.top - ph - 9 >= 12) {
    top = r.top - ph - 9;
  }
  top = Math.max(12, Math.min(top, vh - ph - 12));
  pop.style.left = `${Math.round(left)}px`;
  pop.style.top = `${Math.round(top)}px`;
}

function openInfoPopover(btn, pin) {
  const pop = document.getElementById('infoPopover');
  if (!pop) return;
  const key = btn.dataset.info;
  const html = renderInfoPopoverHtml(key);
  if (!html) return;

  if (activeInfoBtn && activeInfoBtn !== btn) activeInfoBtn.classList.remove('active');
  activeInfoBtn = btn;
  infoPinned = Boolean(pin);
  btn.classList.add('active');

  pop.innerHTML = html;
  pop.classList.add('open');
  pop.setAttribute('aria-hidden', 'false');
  positionInfoPopover();
}

function closeInfoPopover() {
  const pop = document.getElementById('infoPopover');
  if (!pop) return;
  pop.classList.remove('open');
  pop.setAttribute('aria-hidden', 'true');
  if (activeInfoBtn) activeInfoBtn.classList.remove('active');
  activeInfoBtn = null;
  infoPinned = false;
}

// ==================== THEME (WARM ALABASTER LIGHT / DARK) ====================

function syncThemeButton() {
  const btn = document.getElementById('themeToggle');
  if (!btn) return;
  btn.textContent = THEME === 'dark' ? '☀️' : '🌙';
  btn.title = THEME === 'dark'
    ? (LANG === 'tr' ? 'Açık temaya geç' : 'Switch to Light theme')
    : (LANG === 'tr' ? 'Koyu temaya geç' : 'Switch to Dark theme');
}

function toggleTheme() {
  THEME = THEME === 'dark' ? 'light' : 'dark';
  document.documentElement.setAttribute('data-theme', THEME);
  try { localStorage.setItem('IST_PORTAL_THEME', THEME); } catch (e) {}
  syncThemeButton();
  // Dynamically adapt Chart.js & Plotly palettes to the selected theme
  selectDistrict(SELECTED_DISTRICT, false);
  if (FIGS_RENDERED && typeof Plotly !== 'undefined') renderAllNotebookFigures();
}

function getChartThemePalette() {
  if (THEME === 'dark') {
    return {
      grid: 'rgba(148, 163, 184, 0.12)',
      tickX: '#94A3B8',
      tickY: '#CBD5E1',
      paperBg: '#1B232E',
      plotBg: '#161D26',
      fontColor: '#E2E8F0',
      annotBg: 'rgba(16, 21, 28, 0.94)',
      annotBorder: '#258572',
      heatMid: '#1E293B'
    };
  }
  return {
    grid: '#EAECF0',
    tickX: '#5B6678',
    tickY: '#344054',
    paperBg: '#FFFFFF',
    plotBg: '#F8F9FB',
    fontColor: '#182230',
    annotBg: 'rgba(255, 255, 255, 0.96)',
    annotBorder: '#1E6B5C',
    heatMid: '#F4F5F7'
  };
}

// ==================== LAYER CONFIG & COLORS ====================

function getLayerConfig(layerKey) {
  if (layerKey === 'ses_2023_score') {
    if (SES_SCALE_MODE === 'tuik') {
      return {
        title: LANG === 'tr' ? 'TÜİK SES-2023 Skoru' : 'TÜİK SES-2023 Score',
        unit: LANG === 'tr' ? 'puan' : 'pts',
        breaks: [127, 139, 153, 178],
        labels: LANG === 'tr'
          ? ['[127 - 139)  Orta', '[139 - 153)  Yüksek', '[153 - 178]  Çok Yüksek']
          : ['[127 - 139)  Medium', '[139 - 153)  High', '[153 - 178]  Very High'],
        colors: ['#E5F5B0', '#99D594', '#2CA25F']
      };
    }
    return {
      title: LANG === 'tr' ? 'TÜİK SES-2023 (7 Kademe)' : 'TÜİK SES-2023 (7 Steps)',
      unit: LANG === 'tr' ? 'puan' : 'pts',
      breaks: [127, 134, 139, 144, 150, 156, 165, 178],
      colors: ['#F7FCB9', '#D9F0A3', '#ADDD8E', '#78C679', '#41AB5D', '#238443', '#005A32']
    };
  }
  const mapCfg = {
    sege_2022_score: {
      title: LANG === 'tr' ? 'SEGE-2022 Gelişmişlik Endeksi' : 'SEGE-2022 Development Index',
      unit: LANG === 'tr' ? 'skor' : 'score',
      breaks: [0, 1.2, 1.8, 2.4, 3.2, 4.5, 8],
      colors: ['#E0E7FF', '#C7D2FE', '#A5B4FC', '#818CF8', '#6366F1', '#4338CA']
    },
    el_monthly_per_100k: {
      title: LANG === 'tr' ? 'Elektrik: Aylık / 100k Kişi' : 'Electricity: Monthly / 100k',
      unit: LANG === 'tr' ? 'kesinti/ay' : 'outages/mo',
      breaks: [0, 45, 60, 75, 100, 150, 500],
      colors: ['#FEF3C7', '#FDE68A', '#FCD34D', '#F59E0B', '#D97706', '#92400E']
    },
    el_median_duration_min: {
      title: LANG === 'tr' ? 'Elektrik: Medyan Süre (dk)' : 'Electricity: Median Duration (min)',
      unit: LANG === 'tr' ? 'dk' : 'min',
      breaks: [0, 60, 100, 150, 200, 250, 400],
      colors: ['#FEF3C7', '#FDE68A', '#FBBF24', '#D97706', '#B45309', '#78350F']
    },
    su_monthly_per_100k: {
      title: LANG === 'tr' ? 'Su: Aylık / 100k Kişi' : 'Water: Monthly / 100k',
      unit: LANG === 'tr' ? 'kesinti/ay' : 'outages/mo',
      breaks: [0, 2.5, 4, 6, 10, 15, 50],
      colors: ['#E0F2FE', '#BAE6FD', '#7DD3FC', '#38BDF8', '#0284C7', '#075985']
    },
    su_median_duration_min: {
      title: LANG === 'tr' ? 'Su: Medyan Süre (dk)' : 'Water: Median Duration (min)',
      unit: LANG === 'tr' ? 'dk' : 'min',
      breaks: [0, 140, 165, 185, 210, 240, 350],
      colors: ['#E0F2FE', '#BAE6FD', '#7DD3FC', '#38BDF8', '#0284C7', '#0C4A6E']
    }
  };
  return mapCfg[layerKey];
}

function getEffectiveMetric(rec, layerKey) {
  if (!rec) return 0;
  if (EXCLUDE_ZERO_EL) {
    if (layerKey === 'el_monthly_per_100k') return num(rec.el_monthly_per_100k_gt0);
    if (layerKey === 'el_median_duration_min') return num(rec.el_median_duration_min_gt0);
  }
  return num(rec[layerKey]);
}

function getColor(layerKey, val) {
  const cfg = getLayerConfig(layerKey);
  const v = num(val);
  for (let i = cfg.breaks.length - 2; i >= 0; i--) {
    if (v >= cfg.breaks[i]) return cfg.colors[Math.min(i, cfg.colors.length - 1)];
  }
  return cfg.colors[0];
}

// ==================== BOOTSTRAP ====================

async function boot() {
  syncThemeButton();
  if (LANG === 'en') {
    document.getElementById('langToggle').textContent = 'TR';
    document.documentElement.setAttribute('lang', 'en');
    applyTranslations();
  }
  bindUIEvents();
  initInfoPopovers();

  const [bundleRes, geoRes] = await Promise.all([
    fetch('/data/dashboard_bundle.json'),
    fetch('/istanbul_39_ilce.geojson')
  ]);
  if (!bundleRes.ok || !geoRes.ok) {
    showToast('Veri dosyaları yüklenemedi.');
    return;
  }
  APP_DATA = await bundleRes.json();
  GEOJSON_DATA = await geoRes.json();

  DISTRICT_MAP = {};
  (APP_DATA.districts || []).forEach(d => {
    DISTRICT_MAP[normalizeDistrict(d.district)] = d;
  });

  STAT_BY_KEY = {};
  (APP_DATA.statsSummary || []).forEach(s => {
    if (s.stat_key) STAT_BY_KEY[s.stat_key] = s;
  });

  const sortedNames = APP_DATA.districts
    .map(d => d.district)
    .sort((a, b) => String(a).localeCompare(String(b), 'tr'));
  const optsHtml = sortedNames.map(n => `<option value="${escHtml(n)}">${escHtml(n)}</option>`).join('');

  document.getElementById('districtQuickSelect').innerHTML = optsHtml;
  document.getElementById('cmpDistA').innerHTML = optsHtml;
  document.getElementById('cmpDistB').innerHTML = optsHtml;
  document.getElementById('cmpDistA').value = DISTRICT_MAP['KADIKOY'] ? 'Kadıköy' : sortedNames[0];
  document.getElementById('cmpDistB').value = DISTRICT_MAP['ESENYURT'] ? 'Esenyurt' : sortedNames[sortedNames.length - 1];

  document.getElementById('liveDistrictFilter').innerHTML =
    `<option value="">${LANG === 'tr' ? 'Tüm İlçeler (39)' : 'All Districts (39)'}</option>` + optsHtml;

  fillStatSections();

  if (APP_DATA.meta && APP_DATA.meta.counts) {
    const readyCnt = APP_DATA.meta.counts.suKonumlarReady || 0;
    document.getElementById('btnAllCityPins').textContent = `İstanbul Pinleri (${readyCnt})`;
  }

  syncContextualToolbar();
  initMap();
  renderMapLayer();
  fitDistrictBounds(false);

  selectDistrict(DISTRICT_MAP['KADIKOY'] ? 'Kadıköy' : sortedNames[0], false);
  renderDistrictComparison();
  renderMahalleTable();
  renderStatsTable();

  fetchLiveData(false);
}

function bindUIEvents() {
  document.querySelectorAll('.tab-btn').forEach(btn => {
    btn.addEventListener('click', () => switchTab(btn.dataset.tab, btn));
  });
  document.getElementById('langToggle').addEventListener('click', toggleLang);
  document.getElementById('themeToggle').addEventListener('click', toggleTheme);

  document.querySelectorAll('.layer-btn').forEach(btn => {
    btn.addEventListener('click', () => setLayer(btn.dataset.layer, btn));
  });

  document.getElementById('btnScaleTuik').addEventListener('click', () => setSesScale('tuik'));
  document.getElementById('btnScaleDetail').addEventListener('click', () => setSesScale('detail'));
  document.getElementById('btnAllRecs').addEventListener('click', () => setZeroFilter(false));
  document.getElementById('btnGt0Recs').addEventListener('click', () => setZeroFilter(true));

  document.getElementById('btnMahalleDrill').addEventListener('click', toggleMahalleDrill);
  document.getElementById('btnExactPins').addEventListener('click', toggleExactPins);
  document.getElementById('btnAllCityPins').addEventListener('click', toggleAllCityPins);
  document.getElementById('btnExitMahalle').addEventListener('click', exitMahalleView);
  document.getElementById('btnMahMetricCnt').addEventListener('click', () => setMahalleMetric('count'));
  document.getElementById('btnMahMetricHr').addEventListener('click', () => setMahalleMetric('hours'));

  document.getElementById('districtQuickSelect').addEventListener('change', e => selectDistrict(e.target.value, true));

  document.getElementById('btnElCnt').addEventListener('click', () => setElChartMode('count'));
  document.getElementById('btnElDur').addEventListener('click', () => setElChartMode('dur'));
  document.getElementById('btnElMed').addEventListener('click', () => setElChartMode('med'));
  document.getElementById('btnElDetNed').addEventListener('click', () => setElDetailMode('neden'));
  document.getElementById('btnElDetHr').addEventListener('click', () => setElDetailMode('hourly'));

  document.getElementById('btnSuCnt').addEventListener('click', () => setSuChartMode('count'));
  document.getElementById('btnSuDur').addEventListener('click', () => setSuChartMode('dur'));
  document.getElementById('btnSuMed').addEventListener('click', () => setSuChartMode('med'));
  document.getElementById('btnSuDetMah').addEventListener('click', () => setSuDetailMode('mahalle'));
  document.getElementById('btnSuDetHr').addEventListener('click', () => setSuDetailMode('hourly'));

  document.getElementById('cmpDistA').addEventListener('change', renderDistrictComparison);
  document.getElementById('cmpDistB').addEventListener('change', renderDistrictComparison);
  document.getElementById('mahalleSearch').addEventListener('input', renderMahalleTable);
  document.getElementById('statSectionFilter').addEventListener('change', renderStatsTable);

  document.getElementById('btnRefreshLive').addEventListener('click', () => fetchLiveData(true));
  document.getElementById('btnAddCustomUrl').addEventListener('click', submitCustomUrl);
  document.getElementById('liveCatAll').addEventListener('click', () => setLiveCat('all'));
  document.getElementById('liveCatEl').addEventListener('click', () => setLiveCat('Elektrik'));
  document.getElementById('liveCatSu').addEventListener('click', () => setLiveCat('Su'));
  document.getElementById('liveTypeAll').addEventListener('click', () => setLiveType('all'));
  document.getElementById('liveTypePlan').addEventListener('click', () => setLiveType('Gelecek / Planlı'));
  document.getElementById('liveTypeAnlik').addEventListener('click', () => setLiveType('Anlık / Arıza'));
  document.getElementById('liveDistrictFilter').addEventListener('change', renderLiveView);
  document.getElementById('liveSearchInput').addEventListener('input', renderLiveView);
}

// ==================== NAVIGATION & LANGUAGE ====================

function switchTab(id, btn) {
  closeInfoPopover();
  document.querySelectorAll('.view').forEach(v => v.classList.remove('active'));
  document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
  document.getElementById(id).classList.add('active');
  if (btn) btn.classList.add('active');
  if (id === 'mapView' && map) setTimeout(() => map.invalidateSize(), 100);
  if (id === 'figsView') setTimeout(ensurePlotlyRendered, 50);
  if (id === 'liveView' && !LIVE_DATA) fetchLiveData(false);
}

function toggleLang() {
  LANG = LANG === 'tr' ? 'en' : 'tr';
  document.getElementById('langToggle').textContent = LANG === 'tr' ? 'EN' : 'TR';
  document.documentElement.setAttribute('lang', LANG);
  syncThemeButton();
  if (activeInfoBtn) {
    document.getElementById('infoPopover').innerHTML = renderInfoPopoverHtml(activeInfoBtn.dataset.info);
    positionInfoPopover();
  }
  applyTranslations();
  renderMapLayer();
  selectDistrict(SELECTED_DISTRICT, false);
  renderDistrictComparison();
  if (FIGS_RENDERED && typeof Plotly !== 'undefined') renderAllNotebookFigures();
  renderLiveView();
  renderStatsTable();
}

function applyTranslations() {
  const en = LANG === 'en';
  document.getElementById('hdrTitle').textContent = en
    ? 'Istanbul Infrastructure Outages & SES-2023 Portal'
    : 'İstanbul Altyapı Kesintileri & SES-2023 Portalı';
  document.getElementById('hdrSub').textContent = en
    ? '39 Districts • TÜİK SES-2023 • 62,822 Electricity • 11,913 Water Outages'
    : '39 İlçe • TÜİK SES-2023 • 62.822 Elektrik • 11.913 Su Kesintisi';
  document.getElementById('tabBtn1').textContent = en ? '1. Map & District' : '1. Harita & İlçe';
  document.getElementById('tabBtn2').textContent = en ? '2. Correlations & Charts' : '2. Korelasyon & Grafikler';
  document.getElementById('tabBtn3').textContent = en ? '3. Compare & Tests' : '3. Kıyasla & Testler';
  document.getElementById('tabBtn4').textContent = en ? '4. Live Outages' : '4. Canlı Kesintiler';

  document.getElementById('lyrEl100k').textContent = en ? '⚡ Electricity (100k/Mo)' : '⚡ Elektrik (100k/Ay)';
  document.getElementById('lyrElMed').textContent = en ? '⚡ Electricity Median' : '⚡ Elektrik Medyan';
  document.getElementById('lyrSu100k').textContent = en ? '💧 Water (100k/Mo)' : '💧 Su (100k/Ay)';
  document.getElementById('lyrSuMed').textContent = en ? '💧 Water Median' : '💧 Su Medyan';
  document.getElementById('btnScaleTuik').textContent = en ? 'TÜİK 3 Bands' : 'TÜİK 3 Bant';
  document.getElementById('btnScaleDetail').textContent = en ? '7 Steps' : '7 Kademe';
  document.getElementById('btnAllRecs').textContent = en ? 'All (62,822)' : 'Tümü (62.822)';
  document.getElementById('btnGt0Recs').textContent = en ? 'Excl. 0-min (61,938)' : '0-dk Hariç (61.938)';
  document.getElementById('btnMahalleDrill').textContent = en ? 'Neighborhood Polygons' : 'Mahalle Sınırları';
  document.getElementById('btnExactPins').textContent = en ? 'District Pins' : 'İlçe Pinleri';
  const readyCnt = (APP_DATA && APP_DATA.meta && APP_DATA.meta.counts) ? APP_DATA.meta.counts.suKonumlarReady : 730;
  document.getElementById('btnAllCityPins').textContent = en ? `Istanbul Pins (${readyCnt})` : `İstanbul Pinleri (${readyCnt})`;
  document.getElementById('btnExitMahalle').textContent = en ? '← 39 Districts Map' : '← 39 İlçe Haritası';
  document.getElementById('btnMahMetricCnt').textContent = en ? 'Outage Count' : 'Kesinti Sayısı';
  document.getElementById('btnMahMetricHr').textContent = en ? 'Total Hours' : 'Toplam Saat';

  document.getElementById('hElWeekly').textContent = en
    ? '⚡ Weekly Electricity Outages (26 Weeks)'
    : '⚡ Haftalık Elektrik Kesintileri (26 Hafta)';
  document.getElementById('hElDetail').textContent = en
    ? '⚡ Outage Causes & Hourly Profile'
    : '⚡ Kesinti Nedenleri & Saatlik Profil';
  document.getElementById('hSuMonthly').textContent = en
    ? '💧 Monthly Water Outages (22 Months)'
    : '💧 Aylık Su Kesintileri (22 Ay)';
  document.getElementById('hSuDetail').textContent = en
    ? '💧 Neighborhoods & Hourly Profile'
    : '💧 Mahalle Dağılımı & Saatlik Profil';

  document.getElementById('btnElCnt').textContent = en ? 'Count' : 'Sayı';
  document.getElementById('btnElDur').textContent = en ? 'Total Hrs' : 'Top. Saat';
  document.getElementById('btnElMed').textContent = en ? 'Median min' : 'Medyan dk';
  document.getElementById('btnElDetNed').textContent = en ? 'Causes (Top 8)' : 'Nedenler (Top 8)';
  document.getElementById('btnElDetHr').textContent = en ? 'Hourly (00–23)' : 'Saatlik (00–23)';
  document.getElementById('btnSuCnt').textContent = en ? 'Count' : 'Sayı';
  document.getElementById('btnSuDur').textContent = en ? 'Total Hrs' : 'Top. Saat';
  document.getElementById('btnSuMed').textContent = en ? 'Median min' : 'Medyan dk';
  document.getElementById('btnSuDetMah').textContent = en ? 'Top 10 Neighborhoods' : 'Top 10 Mahalle';
  document.getElementById('btnSuDetHr').textContent = en ? 'Water Hourly (00–23)' : 'Su Saatlik (00–23)';

  document.getElementById('fig1Title').textContent = en
    ? 'Chart 1: SES-2023 vs. Electricity Median Duration (Europe/BEDAŞ n=25 vs. Asia/AYEDAŞ n=14)'
    : 'Grafik 1: SES-2023 vs. Elektrik Medyan Kesinti Süresi (Avrupa/BEDAŞ n=25 vs. Asya/AYEDAŞ n=14)';
  document.getElementById('fig2Title').textContent = en
    ? 'Chart 2: Outage Durations by SES-2023 Tertiles (Low / Medium / High • 13 Districts Each)'
    : 'Grafik 2: SES-2023 Gruplarına Göre Kesinti Süreleri (Düşük / Orta / Yüksek • 13\'er İlçe)';
  document.getElementById('fig3Title').textContent = en
    ? 'Chart 3: Monthly Outage Rate per 100k Residents — Top 15 Districts (Electricity & Water)'
    : 'Grafik 3: 100.000 Kişi Başına Aylık Kesinti Sıklığı — Top 15 İlçe (Elektrik & Su)';
  document.getElementById('fig4Title').textContent = en
    ? 'Chart 4: 9×9 Spearman Correlation Heatmap (* p<0.05, ** p<0.01, *** p<0.001)'
    : 'Grafik 4: 9×9 Spearman Korelasyon Isı Haritası (* p<0.05, ** p<0.01, *** p<0.001)';

  document.getElementById('cmpTitle').textContent = en ? 'Side-by-Side District Comparison' : 'İki İlçe Yan Yana Karşılaştırma';
  document.getElementById('mahSearchTitle').textContent = en ? 'İSKİ Water Outages Neighborhood Search (967 Neighborhoods)' : 'İSKİ Su Kesintileri Mahalle Arama (967 Mahalle)';
  const nTests = (APP_DATA && APP_DATA.statsSummary) ? APP_DATA.statsSummary.length : 23;
  document.getElementById('statsTblTitle').textContent = en ? `Statistical Tests & Robustness (${nTests} Tests)` : `İstatistiksel Testler & Robustness (${nTests} Test)`;
  const th3 = {
    thMahDist: ['District', 'İlçe'], thMahName: ['Neighborhood', 'Mahalle'], thMahCnt: ['Outages', 'Kesinti'],
    thMahHr: ['Total hours', 'Top. Saat'], thMahMed: ['Median min', 'Medyan dk'],
    thStSec: ['Section', 'Bölüm'], thStInd: ['Indicator', 'Gösterge'], thStM1: ['Metric 1', 'Metrik 1'], thStM2: ['Metric 2', 'Metrik 2']
  };
  Object.keys(th3).forEach(id => { document.getElementById(id).textContent = th3[id][en ? 0 : 1]; });
  document.getElementById('mahalleSearch').placeholder = en
    ? 'Search a district or neighborhood (e.g. Bağcılar, Caferağa, Hamidiye)...'
    : 'İlçe veya mahalle ara (örn: Bağcılar, Caferağa, Hamidiye)...';
  if (APP_DATA && APP_DATA.statsSummary) fillStatSections();
  document.getElementById('liveBannerTitle').textContent = en
    ? 'Live & Planned Outage Feed (15-Min Auto)'
    : 'Canlı & Planlı Kesinti Akışı (15 Dk Otomatik)';
  document.getElementById('customFeedTitle').textContent = en
    ? '🔗 Add Custom Source (RSS, XML, JSON or Web Page URL)'
    : '🔗 Özel Kaynak Ekle (RSS, XML, JSON veya Haber Sayfası URL)';
  document.getElementById('btnRefreshLive').textContent = en ? '↻ Refresh Now' : '↻ Şimdi Yenile';
  document.getElementById('btnAddCustomUrl').textContent = en ? '+ Add & Fetch' : '+ Ekle & Çek';
  document.getElementById('liveCatAll').textContent = en ? 'All' : 'Tümü';
  document.getElementById('liveCatEl').textContent = en ? '⚡ Electricity' : '⚡ Elektrik';
  document.getElementById('liveCatSu').textContent = en ? '💧 Water' : '💧 Su';
  document.getElementById('liveTypeAll').textContent = en ? 'All Types' : 'Tüm Tipler';
  document.getElementById('liveTypePlan').textContent = en ? 'Upcoming / Planned' : 'Gelecek / Planlı';
  document.getElementById('liveTypeAnlik').textContent = en ? 'Live / Fault' : 'Anlık / Arıza';
}

function syncContextualToolbar() {
  const dom = getLayerDomain(CURRENT_LAYER);
  document.getElementById('ctxSesTools').classList.toggle('hidden', CURRENT_LAYER !== 'ses_2023_score');
  document.getElementById('ctxElTools').classList.toggle('hidden', dom === 'water');
  document.getElementById('ctxWaterTools').classList.toggle('hidden', dom !== 'water');

  document.getElementById('boxElWeekly').classList.toggle('hidden', dom === 'water');
  document.getElementById('boxElDetail').classList.toggle('hidden', dom === 'water');
  document.getElementById('boxSuMonthly').classList.toggle('hidden', dom !== 'water');
  document.getElementById('boxSuDetail').classList.toggle('hidden', dom !== 'water');
}

function setSesScale(mode) {
  SES_SCALE_MODE = mode;
  document.getElementById('btnScaleTuik').classList.toggle('active', mode === 'tuik');
  document.getElementById('btnScaleDetail').classList.toggle('active', mode === 'detail');
  if (CURRENT_LAYER === 'ses_2023_score') renderMapLayer();
}

function setZeroFilter(exclZero) {
  EXCLUDE_ZERO_EL = exclZero;
  document.getElementById('btnAllRecs').classList.toggle('active', !exclZero);
  document.getElementById('btnGt0Recs').classList.toggle('active', exclZero);
  selectDistrict(SELECTED_DISTRICT, false);
  renderDistrictComparison();
}

function setLayer(layerKey, btn) {
  const prevDom = getLayerDomain(CURRENT_LAYER);
  CURRENT_LAYER = layerKey;
  const newDom = getLayerDomain(layerKey);

  document.querySelectorAll('.layer-btn').forEach(b => b.classList.remove('active'));
  if (btn) btn.classList.add('active');
  else {
    const target = document.querySelector(`.layer-btn[data-layer="${layerKey}"]`);
    if (target) target.classList.add('active');
  }

  syncContextualToolbar();
  if (prevDom === 'water' && newDom !== 'water') clearWaterMapOverlays();
  selectDistrict(SELECTED_DISTRICT, false);
}

// ==================== LEAFLET MAP (TÜİK PORTAL STYLE) ====================

function initMap() {
  map = L.map('map', { zoomControl: true, preferCanvas: true }).setView([41.08, 28.94], 9.6);

  const esriStreet = L.tileLayer(
    'https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}',
    { attribution: 'Tiles &copy; Esri | TÜİK & İBB Açık Veri', maxZoom: 17, minZoom: 8 }
  );
  const osmStandard = L.tileLayer(
    'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
    { attribution: '&copy; OpenStreetMap | TÜİK & İBB Açık Veri', maxZoom: 17, minZoom: 8 }
  );
  const darkBase = L.tileLayer(
    'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}',
    { attribution: 'Tiles &copy; Esri | TÜİK & İBB Açık Veri', maxZoom: 17, minZoom: 8 }
  );
  const darkRef = L.tileLayer(
    'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Reference/MapServer/tile/{z}/{y}/{x}',
    { maxZoom: 17, minZoom: 8, opacity: 0.72 }
  );
  const darkLayer = L.layerGroup([darkBase, darkRef]);

  esriStreet.addTo(map);
  L.control.layers({
    'TÜİK Açık Topografik / Yol': esriStreet,
    'OpenStreetMap': osmStandard,
    'Koyu Harita Altlığı': darkLayer
  }, null, { position: 'topright', collapsed: true }).addTo(map);

  legendControl = L.control({ position: 'bottomright' });
  legendControl.onAdd = () => {
    const div = L.DomUtil.create('div', 'legend');
    div.id = 'mapLegend';
    return div;
  };
  legendControl.addTo(map);
  map.on('zoomend', () => {
    const el = document.getElementById('map');
    if (el) el.classList.toggle('map-zoomed', map.getZoom() >= 11);
  });
}

function polygonAreaCentroid(ring) {
  if (!ring || ring.length < 4) return null;
  let area = 0, cx = 0, cy = 0;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const x0 = ring[j][0], y0 = ring[j][1];
    const x1 = ring[i][0], y1 = ring[i][1];
    const f = x0 * y1 - x1 * y0;
    area += f;
    cx += (x0 + x1) * f;
    cy += (y0 + y1) * f;
  }
  area *= 0.5;
  if (Math.abs(area) < 1e-9) return null;
  return { area: Math.abs(area), lat: cy / (6 * area), lon: cx / (6 * area) };
}

function getPolygonVisualCenter(geom, fallback) {
  if (!geom || !geom.coordinates) return fallback;
  let best = null;
  if (geom.type === 'Polygon') {
    best = polygonAreaCentroid(geom.coordinates[0]);
  } else if (geom.type === 'MultiPolygon') {
    geom.coordinates.forEach(poly => {
      if (poly && poly[0]) {
        const c = polygonAreaCentroid(poly[0]);
        if (c && (!best || c.area > best.area)) best = c;
      }
    });
  }
  return best ? [best.lat, best.lon] : fallback;
}

function buildDistrictTooltipHtml(rec, cfg, isWater) {
  const val = getEffectiveMetric(rec, CURRENT_LAYER);
  const sideLbl = rec.side === 'Europe' ? (LANG === 'tr' ? 'Avrupa' : 'Europe') : (LANG === 'tr' ? 'Asya' : 'Asia');
  const detailLine = isWater
    ? `${LANG === 'tr' ? 'Su Kesinti' : 'Water Outages'}: <b>${fmtNum(rec.su_outage_count)}</b> | ${LANG === 'tr' ? 'Top. Saat' : 'Total Hrs'}: <b>${fmtNum(rec.su_total_duration_hr)} sa</b>`
    : `SES-2023: <b>${rec.ses_2023_score}</b> | ${LANG === 'tr' ? 'Elek. Medyan' : 'Elec. Median'}: <b>${EXCLUDE_ZERO_EL ? num(rec.el_median_duration_min_gt0) : num(rec.el_median_duration_min)} dk</b>`;
  return `<strong style="color:#6EE7B7;">${escHtml(rec.district)}</strong> (${sideLbl})<br>` +
    `${escHtml(cfg.title)}: <b>${fmtNum(val)} ${escHtml(cfg.unit)}</b><br>${detailLine}`;
}

function renderMapLayer() {
  if (!map || !APP_DATA || !GEOJSON_DATA) return;
  if (geoLayer) map.removeLayer(geoLayer);
  if (labelsLayer) map.removeLayer(labelsLayer);

  const cfg = getLayerConfig(CURRENT_LAYER);
  const isWater = getLayerDomain(CURRENT_LAYER) === 'water';
  const selBorder = isWater ? '#0284C7' : '#182230';
  const labelCenters = {};

  geoLayer = L.geoJSON(GEOJSON_DATA, {
    style: feat => {
      const rec = DISTRICT_MAP[normalizeDistrict(feat.properties.name)];
      const val = rec ? getEffectiveMetric(rec, CURRENT_LAYER) : null;
      const isSel = rec && rec.district === SELECTED_DISTRICT;
      return {
        fillColor: rec ? getColor(CURRENT_LAYER, val) : '#CBD5E1',
        weight: isSel ? 2.6 : 1.25,
        opacity: 1,
        color: isSel ? selBorder : '#1F2937',
        fillOpacity: isSel ? 0.84 : 0.72
      };
    },
    onEachFeature: (feat, layer) => {
      const rec = DISTRICT_MAP[normalizeDistrict(feat.properties.name)];
      if (!rec) return;
      labelCenters[rec.district] = getPolygonVisualCenter(feat.geometry, DISTRICT_CENTROIDS[rec.district]);
      layer.bindTooltip(buildDistrictTooltipHtml(rec, cfg, isWater), { sticky: true });
      layer.on({
        mouseover: e => e.target.setStyle({ weight: 2.5, color: '#182230', fillOpacity: 0.88 }),
        mouseout: e => geoLayer.resetStyle(e.target),
        click: () => selectDistrict(rec.district, true)
      });
    }
  }).addTo(map);

  labelsLayer = L.layerGroup();
  if (!IN_MAHALLE_VIEW) {
    APP_DATA.districts.forEach(rec => {
      const coords = labelCenters[rec.district] || DISTRICT_CENTROIDS[rec.district];
      if (!coords) return;
      const upperName = String(rec.district).toLocaleUpperCase('tr-TR');
      L.marker(coords, {
        interactive: false,
        icon: L.divIcon({
          className: 'district-label',
          html: upperName,
          iconSize: null,
          iconAnchor: [0, 0]
        })
      }).addTo(labelsLayer);
    });
  }
  labelsLayer.addTo(map);

  const leg = document.getElementById('mapLegend');
  if (leg) {
    let html = `<h4>${escHtml(cfg.title)}</h4>`;
    for (let i = 0; i < cfg.breaks.length - 1; i++) {
      const col = cfg.colors[Math.min(i, cfg.colors.length - 1)];
      const txt = cfg.labels
        ? cfg.labels[i]
        : `[${cfg.breaks[i]} - ${cfg.breaks[i + 1]}${i === cfg.breaks.length - 2 ? ']' : ')'}`;
      html += `<div class="legend-item"><span class="legend-swatch" style="background:${col}"></span><span>${escHtml(txt)}</span></div>`;
    }
    leg.innerHTML = html;
  }
}

function fitDistrictBounds(animate) {
  try {
    if (geoLayer && geoLayer.getBounds && geoLayer.getBounds().isValid()) {
      if (animate) map.flyToBounds(geoLayer.getBounds(), { padding: [12, 12], duration: 0.4 });
      else map.fitBounds(geoLayer.getBounds(), { padding: [12, 12] });
    }
  } catch (e) {}
}

// ==================== WATER MODE: MAHALLE POLYGONS & REAL STREET PINS ====================

function getDistrictMahalleMap(districtName) {
  const dNorm = normalizeDistrict(districtName);
  const out = {};
  (APP_DATA && APP_DATA.suMahalle ? APP_DATA.suMahalle.rows : []).forEach(r => {
    if (normalizeDistrict(r[0]) === dNorm) {
      const mNorm = normalizeMahalleName(r[1]);
      if (!mNorm) return;
      if (!out[mNorm]) {
        out[mNorm] = { mahalle: r[1], count: num(r[2]), hours: num(r[3]), median: num(r[4]) };
      } else {
        out[mNorm].count += num(r[2]);
        out[mNorm].hours = Math.round((out[mNorm].hours + num(r[3])) * 100) / 100;
      }
    }
  });
  return out;
}

function matchMahalleRec(rawOsmName, mahMap, districtName) {
  const k = normalizeMahalleName(rawOsmName);
  if (!k) return null;
  if (mahMap[k]) return mahMap[k];

  const dNorm = normalizeDistrict(districtName || '');
  if (k === 'MERKEZ' && dNorm && mahMap[dNorm + 'MERKEZ']) return mahMap[dNorm + 'MERKEZ'];
  if (dNorm && k === dNorm + 'MERKEZ' && mahMap['MERKEZ']) return mahMap['MERKEZ'];

  const kNoMerkez = k.replace(/MERKEZ$/, '');
  if (kNoMerkez && mahMap[kNoMerkez]) return mahMap[kNoMerkez];
  if (kNoMerkez && mahMap[kNoMerkez + 'MERKEZ']) return mahMap[kNoMerkez + 'MERKEZ'];

  if (k.length >= 4) {
    for (const mk of Object.keys(mahMap)) {
      if (mk.length >= 4 && (mk.startsWith(k) || k.startsWith(mk))) return mahMap[mk];
    }
  }
  return null;
}

function getDistrictBbox(districtName) {
  const dNorm = normalizeDistrict(districtName);
  if (GEOJSON_DATA && GEOJSON_DATA.features) {
    for (const f of GEOJSON_DATA.features) {
      if (normalizeDistrict(f.properties.name) === dNorm) {
        const b = L.geoJSON(f).getBounds();
        if (b && b.isValid()) {
          const pad = 0.008;
          return {
            bounds: b,
            str: `${(b.getSouth() - pad).toFixed(4)},${(b.getWest() - pad).toFixed(4)},${(b.getNorth() + pad).toFixed(4)},${(b.getEast() + pad).toFixed(4)}`
          };
        }
      }
    }
  }
  const c = DISTRICT_CENTROIDS[districtName] || [41.02, 28.97];
  const d = 0.06;
  return {
    bounds: L.latLngBounds([[c[0] - d, c[1] - d], [c[0] + d, c[1] + d]]),
    str: `${(c[0] - d).toFixed(4)},${(c[1] - d).toFixed(4)},${(c[0] + d).toFixed(4)},${(c[1] + d).toFixed(4)}`
  };
}

function clearWaterMapOverlays() {
  IN_MAHALLE_VIEW = false;
  SHOW_EXACT_PINS = false;
  SHOW_ALL_CITY_PINS = false;
  document.getElementById('btnExactPins').classList.remove('active');
  document.getElementById('btnAllCityPins').classList.remove('active');
  document.getElementById('pinStatusTxt').textContent = '';
  document.getElementById('mapDrillBar').classList.remove('visible');
  if (mahalleLayer && map) { map.removeLayer(mahalleLayer); mahalleLayer = null; }
  if (mahalleLabelsLayer && map) { map.removeLayer(mahalleLabelsLayer); mahalleLabelsLayer = null; }
  if (pinsLayer && map) { map.removeLayer(pinsLayer); pinsLayer = null; }
}

function toggleMahalleDrill() {
  MAHALLE_DRILL_ENABLED = !MAHALLE_DRILL_ENABLED;
  document.getElementById('btnMahalleDrill').classList.toggle('active', MAHALLE_DRILL_ENABLED);
  if (!MAHALLE_DRILL_ENABLED) exitMahalleView();
  else if (SELECTED_DISTRICT && getLayerDomain(CURRENT_LAYER) === 'water') enterMahalleView(SELECTED_DISTRICT);
}

function setMahalleMetric(m) {
  MAHALLE_METRIC = m;
  document.getElementById('btnMahMetricCnt').classList.toggle('active', m === 'count');
  document.getElementById('btnMahMetricHr').classList.toggle('active', m === 'hours');
  const dNorm = normalizeDistrict(SELECTED_DISTRICT);
  if (IN_MAHALLE_VIEW && MAHALLE_GEO_CACHE[dNorm]) {
    renderMahalleOverlay(SELECTED_DISTRICT, MAHALLE_GEO_CACHE[dNorm], false);
  }
}

function exitMahalleView() {
  IN_MAHALLE_VIEW = false;
  if (mahalleLayer && map) { map.removeLayer(mahalleLayer); mahalleLayer = null; }
  if (mahalleLabelsLayer && map) { map.removeLayer(mahalleLabelsLayer); mahalleLabelsLayer = null; }
  if (!SHOW_EXACT_PINS && !SHOW_ALL_CITY_PINS) {
    document.getElementById('mapDrillBar').classList.remove('visible');
  } else {
    document.getElementById('mahDrillInfo').textContent = SHOW_ALL_CITY_PINS
      ? 'İstanbul Geneli Gerçek Su Kesintisi Pinleri'
      : `${SELECTED_DISTRICT} — Sokak Pinleri`;
  }
  renderMapLayer();
  fitDistrictBounds(true);
}

async function enterMahalleView(districtName) {
  if (!map || !APP_DATA || getLayerDomain(CURRENT_LAYER) !== 'water') return;
  const dNorm = normalizeDistrict(districtName);
  document.getElementById('mapDrillBar').classList.add('visible');
  document.getElementById('mahDrillInfo').textContent = `${districtName} mahalle sınırları yükleniyor...`;

  const bboxObj = getDistrictBbox(districtName);
  try { map.flyToBounds(bboxObj.bounds, { padding: [18, 18], maxZoom: 13, duration: 0.4 }); } catch (e) {}

  if (MAHALLE_GEO_CACHE[dNorm]) {
    renderMahalleOverlay(districtName, MAHALLE_GEO_CACHE[dNorm], true);
    return;
  }

  try {
    const res = await fetch(`/api/neighborhoods?district=${encodeURIComponent(districtName)}&bbox=${encodeURIComponent(bboxObj.str)}`);
    const payload = await res.json();
    if (payload.ok && payload.geojson && payload.geojson.features && payload.geojson.features.length > 0) {
      MAHALLE_GEO_CACHE[dNorm] = payload.geojson;
      if (SELECTED_DISTRICT === districtName && MAHALLE_DRILL_ENABLED && getLayerDomain(CURRENT_LAYER) === 'water') {
        renderMahalleOverlay(districtName, payload.geojson, true);
      }
      return;
    }
  } catch (e) {}

  const mahCnt = Object.keys(getDistrictMahalleMap(districtName)).length;
  document.getElementById('mahDrillInfo').textContent = `${districtName}: ${mahCnt} mahalle verisi sağ panelde.`;
}

function getMahalleColor(val, maxVal) {
  if (!val || val <= 0) return '#CBD5E1';
  const ratio = Math.min(1, val / Math.max(maxVal, 1));
  const palette = ['#E0F2FE', '#BAE6FD', '#7DD3FC', '#38BDF8', '#0284C7', '#075985'];
  return palette[Math.min(palette.length - 1, Math.floor(ratio * palette.length))];
}

function renderMahalleOverlay(districtName, mahGeoJson, shouldZoom) {
  if (!map || !mahGeoJson || !mahGeoJson.features) return;
  IN_MAHALLE_VIEW = true;

  if (mahalleLayer) map.removeLayer(mahalleLayer);
  if (mahalleLabelsLayer) map.removeLayer(mahalleLabelsLayer);
  if (labelsLayer) map.removeLayer(labelsLayer);

  const mahMap = getDistrictMahalleMap(districtName);
  const vals = Object.values(mahMap).map(m => MAHALLE_METRIC === 'hours' ? m.hours : m.count);
  const maxVal = vals.length ? Math.max(...vals) : 10;
  let matchedCount = 0;

  mahalleLabelsLayer = L.layerGroup();

  mahalleLayer = L.geoJSON(mahGeoJson, {
    style: feat => {
      const rawName = (feat.properties && feat.properties.name) || '';
      const rec = matchMahalleRec(rawName, mahMap, districtName);
      const val = rec ? (MAHALLE_METRIC === 'hours' ? rec.hours : rec.count) : 0;
      return {
        fillColor: getMahalleColor(val, maxVal),
        weight: 1.2, opacity: 1, color: '#182230', fillOpacity: rec ? 0.80 : 0.35
      };
    },
    onEachFeature: (feat, layer) => {
      const rawName = (feat.properties && feat.properties.name) || 'Mahalle';
      const rec = matchMahalleRec(rawName, mahMap, districtName);
      if (rec) matchedCount++;
      const tipHtml = rec
        ? `<strong style="color:#7DD3FC;">${escHtml(rawName)}</strong> (${escHtml(districtName)})<br>` +
          `İSKİ Su Kesintisi: <b>${fmtNum(rec.count)} kez</b><br>` +
          `Toplam Süre: <b>${fmtNum(rec.hours)} saat</b> | Medyan: <b>${fmtNum(rec.median)} dk</b>`
        : `<strong>${escHtml(rawName)}</strong> (${escHtml(districtName)})<br>İSKİ kaydı 0 / eşleşmedi`;
      layer.bindTooltip(tipHtml, { sticky: true });
      layer.on({
        mouseover: e => e.target.setStyle({ weight: 2.4, color: '#182230', fillOpacity: 0.92 }),
        mouseout: e => mahalleLayer.resetStyle(e.target)
      });
      try {
        const c = getPolygonVisualCenter(feat.geometry, [layer.getBounds().getCenter().lat, layer.getBounds().getCenter().lng]);
        const shortLbl = rawName.replace(/\s*Mahallesi$/i, '').replace(/\s*Mah\.?$/i, '');
        L.marker(c, {
          interactive: false,
          icon: L.divIcon({ className: 'mah-label', html: escHtml(shortLbl), iconSize: null, iconAnchor: [0, 0] })
        }).addTo(mahalleLabelsLayer);
      } catch (e) {}
    }
  }).addTo(map);
  mahalleLabelsLayer.addTo(map);

  if (shouldZoom) {
    try {
      if (mahalleLayer.getBounds().isValid()) {
        map.flyToBounds(mahalleLayer.getBounds(), { padding: [18, 18], maxZoom: 14, duration: 0.4 });
      }
    } catch (e) {}
  }

  document.getElementById('mahDrillInfo').textContent =
    `${districtName}: ${mahGeoJson.features.length} mahalle (${matchedCount} eşleşen İSKİ verisi)`;

  const leg = document.getElementById('mapLegend');
  if (leg) {
    const unit = MAHALLE_METRIC === 'hours' ? 'saat' : 'kesinti';
    const title = `${districtName} Mahalleleri (${MAHALLE_METRIC === 'hours' ? 'Toplam Saat' : 'Kesinti Sayısı'})`;
    const palette = ['#E0F2FE', '#BAE6FD', '#7DD3FC', '#38BDF8', '#0284C7', '#075985'];
    const step = maxVal / palette.length;
    let html = `<h4>${escHtml(title)}</h4>`;
    html += `<div class="legend-item"><span class="legend-swatch" style="background:#CBD5E1"></span><span>0 / Kayıt yok</span></div>`;
    for (let i = 0; i < palette.length; i++) {
      html += `<div class="legend-item"><span class="legend-swatch" style="background:${palette[i]}"></span><span>${(i * step).toFixed(1)} – ${((i + 1) * step).toFixed(1)} ${unit}</span></div>`;
    }
    leg.innerHTML = html;
  }
}

async function ensureWaterPinsLoaded() {
  if (WATER_PINS_ALL) return WATER_PINS_ALL;
  const res = await fetch('/data/su_konumlar.json');
  if (!res.ok) return [];
  WATER_PINS_ALL = await res.json();
  return WATER_PINS_ALL;
}

async function toggleExactPins() {
  SHOW_EXACT_PINS = !SHOW_EXACT_PINS;
  if (SHOW_EXACT_PINS) {
    SHOW_ALL_CITY_PINS = false;
    document.getElementById('btnAllCityPins').classList.remove('active');
  }
  document.getElementById('btnExactPins').classList.toggle('active', SHOW_EXACT_PINS);
  if (!SHOW_EXACT_PINS) {
    if (pinsLayer && map) { map.removeLayer(pinsLayer); pinsLayer = null; }
    document.getElementById('pinStatusTxt').textContent = '';
    if (!IN_MAHALLE_VIEW) document.getElementById('mapDrillBar').classList.remove('visible');
    return;
  }
  await renderWaterPins(false);
}

async function toggleAllCityPins() {
  SHOW_ALL_CITY_PINS = !SHOW_ALL_CITY_PINS;
  if (SHOW_ALL_CITY_PINS) {
    SHOW_EXACT_PINS = false;
    document.getElementById('btnExactPins').classList.remove('active');
  }
  document.getElementById('btnAllCityPins').classList.toggle('active', SHOW_ALL_CITY_PINS);
  if (!SHOW_ALL_CITY_PINS) {
    if (pinsLayer && map) { map.removeLayer(pinsLayer); pinsLayer = null; }
    document.getElementById('pinStatusTxt').textContent = '';
    if (!IN_MAHALLE_VIEW) document.getElementById('mapDrillBar').classList.remove('visible');
    return;
  }
  await renderWaterPins(true);
}

async function renderWaterPins(allCity) {
  const allRows = await ensureWaterPinsLoaded();
  const dNorm = normalizeDistrict(SELECTED_DISTRICT);
  const subset = allCity
    ? allRows
    : allRows.filter(p => normalizeDistrict(p.district) === dNorm);
  const validPins = subset.filter(p => typeof p.lat === 'number' && typeof p.lon === 'number' && p.lat > 40);

  if (pinsLayer && map) { map.removeLayer(pinsLayer); pinsLayer = null; }
  pinsLayer = L.layerGroup();

  validPins.forEach(p => {
    const r = Math.min(9.5, 4.2 + (num(p.count) - 1) * 1.4);
    const m = L.circleMarker([p.lat, p.lon], {
      radius: r, fillColor: '#0284C7', color: '#FFFFFF', weight: 1.4, fillOpacity: 0.90
    });
    m.bindPopup(
      `<div style="font-size:12px;line-height:1.48;max-width:260px;">` +
      `<div style="font-weight:800;color:var(--water-text);margin-bottom:4px;">💧 İSKİ Gerçek Sokak Konumu</div>` +
      `<div><b>Adres:</b> ${escHtml(p.addr)}</div>` +
      `<div><b>Mahalle:</b> ${escHtml(p.mahalle)} (${escHtml(p.district)})</div>` +
      `<div><b>Tekrar / Süre:</b> ${fmtNum(p.count)} kesinti • <b>${fmtNum(p.hours)} saat</b></div>` +
      `<div><b>Sebep:</b> ${escHtml(p.reason)}</div>` +
      `<div><b>Son Tarih:</b> ${escHtml(p.lastDate)}</div></div>`
    );
    m.bindTooltip(`<b>${escHtml(p.addr)}</b><br>${fmtNum(p.count)} kesinti (${fmtNum(p.hours)} sa)`);
    m.addTo(pinsLayer);
  });

  pinsLayer.addTo(map);
  document.getElementById('mapDrillBar').classList.add('visible');
  document.getElementById('pinStatusTxt').textContent = allCity
    ? `İstanbul: ${fmtNum(validPins.length)} / ${fmtNum(subset.length)} gerçek pin`
    : `${SELECTED_DISTRICT}: ${fmtNum(validPins.length)} / ${fmtNum(subset.length)} gerçek pin`;
}

// ==================== CONTEXTUAL DISTRICT DETAIL PANEL ====================

function selectDistrict(name, triggerDrill) {
  const rec = DISTRICT_MAP[normalizeDistrict(name)];
  if (!rec) return;
  SELECTED_DISTRICT = rec.district;
  document.getElementById('districtQuickSelect').value = rec.district;

  const dom = getLayerDomain(CURRENT_LAYER);
  const en = LANG === 'en';
  document.getElementById('pName').textContent = rec.district;

  const sideLbl = rec.side === 'Europe' ? (en ? 'European Side' : 'Avrupa Yakası') : (en ? 'Asian Side' : 'Asya Yakası');
  const sideCls = rec.side === 'Europe' ? 'badge-eu' : 'badge-as';
  const modeLabel = dom === 'water'
    ? (en ? '💧 Water Mode' : '💧 Su Modu')
    : (dom === 'electricity' ? (en ? '⚡ Electricity Mode' : '⚡ Elektrik Modu') : (en ? '📊 SES Overview' : '📊 SES & Genel'));

  document.getElementById('pBadges').innerHTML =
    `<span class="badge ${sideCls}">${sideLbl}</span>` +
    `<span class="badge badge-ses">SES-2023: ${rec.ses_2023_score} • ${escHtml(rec.ses_group)}</span>` +
    `<span class="badge badge-mode">${modeLabel}</span>`;
  document.getElementById('pPop').textContent = `${en ? 'Pop (2025)' : 'Nüfus (2025)'}: ${fmtNum(rec.population_2025)}`;
  document.getElementById('pUtil').textContent = dom === 'water'
    ? (en ? 'Utility: İSKİ' : 'Kurum: İSKİ')
    : `${en ? 'Utility' : 'Dağıtım'}: ${rec.utility}`;

  const elCnt = EXCLUDE_ZERO_EL ? num(rec.el_count_gt0) : num(rec.el_outage_count);
  const el100k = EXCLUDE_ZERO_EL ? num(rec.el_monthly_per_100k_gt0) : num(rec.el_monthly_per_100k);
  const elMed = EXCLUDE_ZERO_EL ? num(rec.el_median_duration_min_gt0) : num(rec.el_median_duration_min);
  const elMean = EXCLUDE_ZERO_EL ? num(rec.el_mean_duration_min_gt0) : num(rec.el_mean_duration_min);
  const elHr = EXCLUDE_ZERO_EL ? num(rec.el_total_duration_hr_gt0) : num(rec.el_total_duration_hr);

  const suCnt = num(rec.su_outage_count);
  const su100k = num(rec.su_monthly_per_100k);
  const suMed = num(rec.su_median_duration_min);
  const suMean = num(rec.su_mean_duration_min);
  const suHr = num(rec.su_total_duration_hr);
  const suMaxHr = (num(rec.su_max_duration_min) / 60).toFixed(1);

  if (dom === 'water') {
    document.getElementById('pKpis').innerHTML = `
      <div class="kpi water-kpi"><div class="lbl">${en ? 'Water Outages' : 'Toplam Su Kesintisi'}</div><div class="val water">${fmtNum(suCnt)}</div><div class="sub">May 2022–${en ? 'Feb' : 'Şub'} 2024</div></div>
      <div class="kpi water-kpi"><div class="lbl">${en ? 'Rate / 100k-Mo' : '100k Kişi / Aylık'}</div><div class="val water">${fmtNum(su100k)}</div><div class="sub">${en ? 'Monthly avg' : 'Aylık ort'}: ${fmtNum(rec.su_monthly_outages)}</div></div>
      <div class="kpi water-kpi"><div class="lbl">${en ? 'Total Hours' : 'Toplam Kesinti Saati'}</div><div class="val primary">${fmtNum(suHr)} ${en ? 'hr' : 'sa'}</div><div class="sub">${en ? 'Max event' : 'Maks tekil'}: ${suMaxHr} ${en ? 'hr' : 'sa'}</div></div>
      <div class="kpi water-kpi"><div class="lbl">${en ? 'Median Duration' : 'Medyan Süre'}</div><div class="val">${fmtNum(suMed)} ${en ? 'min' : 'dk'}</div><div class="sub">≈ ${(suMed / 60).toFixed(2)} ${en ? 'hr' : 'saat'}</div></div>
      <div class="kpi water-kpi"><div class="lbl">${en ? 'Mean Duration' : 'Ortalama Süre'}</div><div class="val">${fmtNum(suMean)} ${en ? 'min' : 'dk'}</div><div class="sub">≈ ${(suMean / 60).toFixed(2)} ${en ? 'hr' : 'saat'}</div></div>
      <div class="kpi water-kpi"><div class="lbl">SES-2023 / SEGE-2022</div><div class="val primary">${rec.ses_2023_score}</div><div class="sub">SEGE: ${fmtNum(rec.sege_2022_score)} • ${escHtml(enLabel(rec.tuik_band))}</div></div>
    `;
    renderSuMonthlyChart();
    renderSuDetailChart();
  } else {
    document.getElementById('pKpis').innerHTML = `
      <div class="kpi"><div class="lbl">${en ? 'Electricity Outages' : 'Elektrik Kesintisi'} ${EXCLUDE_ZERO_EL ? (en ? '(>0 min)' : '(>0 dk)') : ''}</div><div class="val amber">${fmtNum(elCnt)}</div><div class="sub">${fmtNum(el100k)} / 100k-${en ? 'mo' : 'ay'}</div></div>
      <div class="kpi"><div class="lbl">${en ? 'Median Duration' : 'Elektrik Medyan Süre'}</div><div class="val amber">${fmtNum(elMed)} ${en ? 'min' : 'dk'}</div><div class="sub">${en ? 'Mean' : 'Ort'}: ${fmtNum(elMean)} ${en ? 'min' : 'dk'} (${(elMean / 60).toFixed(1)} ${en ? 'hr' : 'sa'})</div></div>
      <div class="kpi"><div class="lbl">${en ? 'Total Hours' : 'Toplam Elektrik Saati'}</div><div class="val">${fmtNum(elHr)} ${en ? 'hr' : 'sa'}</div><div class="sub">${en ? '0-min' : '0-dk'}: ${fmtNum(rec.el_momentary_0min)}</div></div>
      <div class="kpi"><div class="lbl">${en ? 'Affected Subscribers' : 'Etkilenen Abone'}</div><div class="val">${(num(rec.el_affected_subscribers) / 1e6).toFixed(2)}M</div><div class="sub">${en ? 'Jan–Jun 2026 (6 mo)' : 'Oca–Haz 2026 (6 ay)'}</div></div>
      <div class="kpi"><div class="lbl">SES-2023</div><div class="val primary">${rec.ses_2023_score}</div><div class="sub">${escHtml(enLabel(rec.tuik_band))}</div></div>
      <div class="kpi"><div class="lbl">SEGE-2022</div><div class="val">${fmtNum(rec.sege_2022_score)}</div><div class="sub">${en ? 'Tier' : 'Kademe'} ${rec.sege_tier} • ${en ? 'Water' : 'Su'}: ${fmtNum(suCnt)}</div></div>
    `;
    renderElWeeklyChart();
    renderElDetailChart();
  }

  if (map) {
    if (dom === 'water') {
      if ((triggerDrill || IN_MAHALLE_VIEW) && MAHALLE_DRILL_ENABLED) enterMahalleView(rec.district);
      else renderMapLayer();
      if (SHOW_EXACT_PINS) renderWaterPins(false);
    } else {
      renderMapLayer();
    }
  }
}

function themedChartScales(isHorizontal) {
  const pal = getChartThemePalette();
  return {
    x: {
      beginAtZero: true,
      grid: { color: pal.grid },
      ticks: { color: pal.tickX, font: { size: 10, family: 'Inter, sans-serif' }, maxRotation: isHorizontal ? 0 : 45 }
    },
    y: {
      beginAtZero: true,
      grid: { color: pal.grid },
      ticks: { color: pal.tickY, font: { size: 10.2, family: 'Inter, sans-serif' } }
    }
  };
}

function setElChartMode(mode) {
  EL_CHART_MODE = mode;
  ['btnElCnt', 'btnElDur', 'btnElMed'].forEach(id => document.getElementById(id).classList.remove('active'));
  document.getElementById(mode === 'count' ? 'btnElCnt' : mode === 'dur' ? 'btnElDur' : 'btnElMed').classList.add('active');
  renderElWeeklyChart();
}

function renderElWeeklyChart() {
  if (typeof Chart === 'undefined' || !APP_DATA || !APP_DATA.elWeekly) return;
  const selKey = normalizeDistrict(SELECTED_DISTRICT);
  const rows = APP_DATA.elWeekly.rows.filter(r => normalizeDistrict(r[0]) === selKey);
  const labels = rows.map(r => enLabel(r[2]));
  let idx = EXCLUDE_ZERO_EL ? 4 : 3;
  let color = '#D97706';
  let labelTxt = LANG === 'tr' ? 'Haftalık Elektrik Kesintisi' : 'Weekly Electricity Outages';
  if (EL_CHART_MODE === 'dur') { idx = 5; color = '#1E6B5C'; labelTxt = LANG === 'tr' ? 'Toplam Süre (Saat)' : 'Total Duration (hr)'; }
  else if (EL_CHART_MODE === 'med') { idx = EXCLUDE_ZERO_EL ? 7 : 6; color = '#6D28D9'; labelTxt = LANG === 'tr' ? 'Medyan Süre (dk)' : 'Median Duration (min)'; }

  if (elChartInst) elChartInst.destroy();
  elChartInst = new Chart(document.getElementById('elWeeklyChart'), {
    type: 'bar',
    data: {
      labels,
      datasets: [{ label: labelTxt, data: rows.map(r => num(r[idx])), backgroundColor: color + 'CC', borderColor: color, borderWidth: 1, borderRadius: 4 }]
    },
    options: {
      animation: { duration: 180 },
      responsive: true, maintainAspectRatio: false,
      plugins: { legend: { display: false } },
      scales: themedChartScales(false)
    }
  });
}

function setElDetailMode(mode) {
  EL_DETAIL_MODE = mode;
  document.getElementById('btnElDetNed').classList.toggle('active', mode === 'neden');
  document.getElementById('btnElDetHr').classList.toggle('active', mode === 'hourly');
  renderElDetailChart();
}

function renderElDetailChart() {
  if (typeof Chart === 'undefined' || !APP_DATA) return;
  if (elDetailInst) elDetailInst.destroy();
  const selKey = normalizeDistrict(SELECTED_DISTRICT);

  if (EL_DETAIL_MODE === 'hourly') {
    const rows = (APP_DATA.elHourly ? APP_DATA.elHourly.rows : []).filter(r => normalizeDistrict(r[0]) === selKey);
    elDetailInst = new Chart(document.getElementById('elDetailChart'), {
      type: 'bar',
      data: {
        labels: rows.map(r => String(r[1]).padStart(2, '0') + ':00'),
        datasets: [{ label: LANG === 'tr' ? 'Saatlik Elektrik Kesintisi' : 'Hourly Outages', data: rows.map(r => num(r[2])), backgroundColor: '#D97706CC', borderRadius: 3 }]
      },
      options: { animation: { duration: 180 }, responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false } }, scales: themedChartScales(false) }
    });
    return;
  }

  const rows = (APP_DATA.elReason ? APP_DATA.elReason.rows : []).filter(r => normalizeDistrict(r[0]) === selKey).slice(0, 8);
  elDetailInst = new Chart(document.getElementById('elDetailChart'), {
    type: 'bar',
    data: {
      labels: rows.map(r => String(r[1]).length > 34 ? String(r[1]).slice(0, 32) + '…' : r[1]),
      datasets: [{ label: LANG === 'tr' ? 'Kesinti Sayısı' : 'Outage Count', data: rows.map(r => num(r[2])), backgroundColor: '#1E6B5CCC', borderRadius: 4 }]
    },
    options: { animation: { duration: 180 }, indexAxis: 'y', responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false } }, scales: themedChartScales(true) }
  });
}

function setSuChartMode(mode) {
  SU_CHART_MODE = mode;
  ['btnSuCnt', 'btnSuDur', 'btnSuMed'].forEach(id => document.getElementById(id).classList.remove('active'));
  document.getElementById(mode === 'count' ? 'btnSuCnt' : mode === 'dur' ? 'btnSuDur' : 'btnSuMed').classList.add('active');
  renderSuMonthlyChart();
}

function renderSuMonthlyChart() {
  if (typeof Chart === 'undefined' || !APP_DATA || !APP_DATA.suMonthly) return;
  const selKey = normalizeDistrict(SELECTED_DISTRICT);
  const rows = APP_DATA.suMonthly.rows.filter(r => normalizeDistrict(r[0]) === selKey);
  const labels = rows.map(r => String(r[1]).slice(0, 7));
  const idx = SU_CHART_MODE === 'count' ? 2 : (SU_CHART_MODE === 'dur' ? 3 : 4);
  const labelTxt = SU_CHART_MODE === 'count'
    ? (LANG === 'tr' ? 'Aylık Su Kesintisi' : 'Monthly Water Outages')
    : (SU_CHART_MODE === 'dur' ? (LANG === 'tr' ? 'Toplam Süre (Saat)' : 'Total Hours') : (LANG === 'tr' ? 'Medyan Süre (dk)' : 'Median (min)'));

  if (suChartInst) suChartInst.destroy();
  suChartInst = new Chart(document.getElementById('suMonthlyChart'), {
    type: 'line',
    data: {
      labels,
      datasets: [{
        label: labelTxt, data: rows.map(r => num(r[idx])),
        borderColor: '#0284C7', backgroundColor: 'rgba(2, 132, 199, 0.14)',
        fill: true, tension: 0.28, pointRadius: 3, pointBackgroundColor: '#0284C7'
      }]
    },
    options: { animation: { duration: 180 }, responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false } }, scales: themedChartScales(false) }
  });
}

function setSuDetailMode(mode) {
  SU_DETAIL_MODE = mode;
  document.getElementById('btnSuDetMah').classList.toggle('active', mode === 'mahalle');
  document.getElementById('btnSuDetHr').classList.toggle('active', mode === 'hourly');
  renderSuDetailChart();
}

function renderSuDetailChart() {
  if (typeof Chart === 'undefined' || !APP_DATA) return;
  if (suDetailInst) { suDetailInst.destroy(); suDetailInst = null; }
  const selKey = normalizeDistrict(SELECTED_DISTRICT);
  const emptyEl = document.getElementById('suDetailEmpty');

  if (SU_DETAIL_MODE === 'hourly') {
    const rows = (APP_DATA.suHourly && APP_DATA.suHourly.rows ? APP_DATA.suHourly.rows : [])
      .filter(r => normalizeDistrict(r[0]) === selKey);
    if (rows.length === 0) {
      emptyEl.textContent = LANG === 'tr'
        ? 'Veritabanında Su_Saatlik sekmesi yer almıyor (sıfır halüsinasyon kuralı gereği sentetik saatlik veri üretilmedi).'
        : 'Su_Saatlik sheet is not present in the workbook (no synthetic hourly data fabricated).';
      emptyEl.classList.remove('hidden');
      return;
    }
    emptyEl.classList.add('hidden');
    suDetailInst = new Chart(document.getElementById('suDetailChart'), {
      type: 'bar',
      data: {
        labels: rows.map(r => String(r[1]).padStart(2, '0') + ':00'),
        datasets: [{ label: LANG === 'tr' ? 'Su Kesintisi (Saatlik)' : 'Water Outages (Hourly)', data: rows.map(r => num(r[2])), backgroundColor: '#0284C7CC', borderRadius: 3 }]
      },
      options: { animation: { duration: 180 }, responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false } }, scales: themedChartScales(false) }
    });
    return;
  }

  emptyEl.classList.add('hidden');
  const rows = (APP_DATA.suMahalle ? APP_DATA.suMahalle.rows : [])
    .filter(r => normalizeDistrict(r[0]) === selKey)
    .slice(0, 10);
  suDetailInst = new Chart(document.getElementById('suDetailChart'), {
    type: 'bar',
    data: {
      labels: rows.map(r => r[1]),
      datasets: [{ label: LANG === 'tr' ? 'Su Kesintisi (Mahalle)' : 'Water Outages (Neighborhood)', data: rows.map(r => num(r[2])), backgroundColor: '#0284C7CC', borderRadius: 4 }]
    },
    options: { animation: { duration: 180 }, indexAxis: 'y', responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false } }, scales: themedChartScales(true) }
  });
}

// ==================== TAB 2: PLOTLY CORRELATIONS & FIGURES ====================

function ensurePlotlyRendered() {
  if (typeof Plotly === 'undefined') {
    setTimeout(ensurePlotlyRendered, 250);
    return;
  }
  if (!FIGS_RENDERED) {
    FIGS_RENDERED = true;
    renderAllNotebookFigures();
  } else {
    ['fig1Plot', 'fig2Plot', 'fig3Plot', 'fig4Plot'].forEach(id => {
      try { Plotly.Plots.resize(document.getElementById(id)); } catch (e) {}
    });
  }
}

function olsLine(xs, ys) {
  const n = xs.length;
  const mx = xs.reduce((a, b) => a + b, 0) / n;
  const my = ys.reduce((a, b) => a + b, 0) / n;
  let numSum = 0, denSum = 0;
  for (let i = 0; i < n; i++) {
    numSum += (xs[i] - mx) * (ys[i] - my);
    denSum += (xs[i] - mx) * (xs[i] - mx);
  }
  const m = denSum ? numSum / denSum : 0;
  const b = my - m * mx;
  const minX = Math.min(...xs) - 1, maxX = Math.max(...xs) + 1;
  return { x: [minX, maxX], y: [m * minX + b, m * maxX + b] };
}

function fmtP(p) {
  const n = num(p);
  return n < 0.0001 ? '< 0.0001' : '= ' + n.toFixed(4);
}

function renderAllNotebookFigures() {
  if (typeof Plotly === 'undefined' || !APP_DATA) return;
  const D = APP_DATA.districts;
  const en = LANG === 'en';
  const pal = getChartThemePalette();
  const isDark = THEME === 'dark';
  const baseLayout = {
    paper_bgcolor: pal.paperBg,
    plot_bgcolor: pal.plotBg,
    font: { color: pal.fontColor, family: 'Inter, sans-serif' }
  };

  // Chart 1: SES-2023 vs Electricity Median Duration
  const eu = D.filter(d => d.side === 'Europe');
  const as = D.filter(d => d.side === 'Asia');
  const euLine = olsLine(eu.map(d => num(d.ses_2023_score)), eu.map(d => num(d.el_median_duration_min)));
  const asLine = olsLine(as.map(d => num(d.ses_2023_score)), as.map(d => num(d.el_median_duration_min)));

  const sAll = STAT_BY_KEY['corr_el_med'] || {};
  const sEu  = STAT_BY_KEY['side_eu_el_median_duration_min'] || {};
  const sAs  = STAT_BY_KEY['side_as_el_median_duration_min'] || {};
  const medianOf = arr => { const v = arr.map(num).sort((a, b) => a - b); const m = Math.floor(v.length / 2); return v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2; };

  const fig1Annot =
    `<b>${en ? 'All' : 'Genel'} (n=39):</b> Spearman ρ = ${num(sAll.val_rho).toFixed(3)} (p ${fmtP(sAll.val_sp)})<br>` +
    `<b>${en ? 'Europe' : 'Avrupa'} (n=25):</b> Spearman ρ = ${num(sEu.val_rho).toFixed(3)} (p ${fmtP(sEu.val_sp)})<br>` +
    `<b>${en ? 'Asia' : 'Asya'} (n=14):</b> Spearman ρ = ${num(sAs.val_rho).toFixed(3)} (p ${fmtP(sAs.val_sp)})<br>` +
    `<b>${en ? 'Median, Europe vs. Asia' : 'Medyan, Avrupa vs. Asya'}:</b> ${medianOf(eu.map(d => d.el_median_duration_min)).toFixed(1)} vs. ${medianOf(as.map(d => d.el_median_duration_min)).toFixed(1)} ${en ? 'min' : 'dk'}`;

  Plotly.newPlot('fig1Plot', [
    {
      x: eu.map(d => num(d.ses_2023_score)), y: eu.map(d => num(d.el_median_duration_min)), text: eu.map(d => d.district),
      mode: 'markers+text', textposition: 'top center',
      textfont: { size: 10, color: isDark ? '#FDE68A' : '#92400E' },
      name: en ? 'European Side — BEDAŞ (n=25)' : 'Avrupa Yakası — BEDAŞ (n=25)',
      marker: { color: '#D97706', size: 10.5, line: { color: pal.paperBg, width: 1.3 } },
      hovertemplate: '<b>%{text}</b><br>SES-2023: %{x}<br>Medyan: %{y} dk<extra></extra>'
    },
    { x: euLine.x, y: euLine.y, mode: 'lines', showlegend: false, line: { color: '#D97706', dash: 'dash', width: 2.2 }, hoverinfo: 'skip' },
    {
      x: as.map(d => num(d.ses_2023_score)), y: as.map(d => num(d.el_median_duration_min)), text: as.map(d => d.district),
      mode: 'markers+text', textposition: 'top center',
      textfont: { size: 10, color: isDark ? '#BAE6FD' : '#075985' },
      name: en ? 'Asian Side — AYEDAŞ (n=14)' : 'Asya Yakası — AYEDAŞ (n=14)',
      marker: { color: '#0284C7', size: 10.5, line: { color: pal.paperBg, width: 1.3 } },
      hovertemplate: '<b>%{text}</b><br>SES-2023: %{x}<br>Medyan: %{y} dk<extra></extra>'
    },
    { x: asLine.x, y: asLine.y, mode: 'lines', showlegend: false, line: { color: '#0284C7', width: 2.4 }, hoverinfo: 'skip' }
  ], Object.assign({}, baseLayout, {
    xaxis: { title: en ? 'TÜİK Average SES-2023 Score' : 'TÜİK Ortalama SES-2023 Skoru', range: [123, 181], gridcolor: pal.grid },
    yaxis: { title: en ? 'Electricity Median Outage Duration (min)' : 'Elektrik Medyan Kesinti Süresi (dk)', range: [20, 335], gridcolor: pal.grid },
    legend: { orientation: 'h', y: 1.12, x: 0 },
    annotations: [{
      xref: 'paper', yref: 'paper', x: 0.99, y: 0.98, xanchor: 'right', yanchor: 'top', showarrow: false,
      align: 'left', bgcolor: pal.annotBg, bordercolor: pal.annotBorder, borderpad: 8,
      font: { size: 11.4, color: pal.fontColor }, text: fig1Annot
    }],
    margin: { t: 45, r: 20, b: 55, l: 60 }
  }), { responsive: true });

  // Chart 2: Boxplots across 3 SES tertiles
  const groups = ['Low (Bottom 13)', 'Medium (14-26)', 'High (Top 13)'];
  const grpLabels = en ? ['Low (Bottom 13)', 'Medium (14–26)', 'High (Top 13)'] : ['Düşük (Alt 13)', 'Orta (14–26)', 'Yüksek (Üst 13)'];
  const grpColors = ['#E11D48', '#D97706', '#1E6B5C'];
  const fig2Traces = [];
  groups.forEach((g, idx) => {
    const sub = D.filter(d => d.ses_group === g);
    fig2Traces.push({
      y: sub.map(d => num(d.el_median_duration_min)), text: sub.map(d => d.district),
      name: grpLabels[idx], type: 'box', boxpoints: 'all', jitter: 0.35, pointpos: 0,
      marker: { color: grpColors[idx], size: 7 }, xaxis: 'x1', yaxis: 'y1', showlegend: false,
      hovertemplate: '<b>%{text}</b><br>%{y} dk<extra></extra>'
    });
    fig2Traces.push({
      y: sub.map(d => num(d.su_median_duration_min)), text: sub.map(d => d.district),
      name: grpLabels[idx], type: 'box', boxpoints: 'all', jitter: 0.35, pointpos: 0,
      marker: { color: grpColors[idx], size: 7 }, xaxis: 'x2', yaxis: 'y2', showlegend: false,
      hovertemplate: '<b>%{text}</b><br>%{y} dk<extra></extra>'
    });
  });

  const grpMed = (g, col) => medianOf(D.filter(d => d.ses_group === g).map(d => d[col]));
  const diffTxt = col => { const v = grpMed('Low (Bottom 13)', col) - grpMed('High (Top 13)', col); return `${v >= 0 ? '+' : ''}${v.toFixed(0)} ${en ? 'min' : 'dk'}`; };
  const diffLbl = en ? 'median Low − High' : 'medyan Düşük − Yüksek';
  Plotly.newPlot('fig2Plot', fig2Traces, Object.assign({}, baseLayout, {
    grid: { rows: 1, columns: 2, pattern: 'independent' },
    xaxis:  { gridcolor: pal.grid },
    xaxis2: { gridcolor: pal.grid },
    yaxis:  { title: en ? 'Electricity Median (min)' : 'Elektrik Medyan Süre (dk)', gridcolor: pal.grid },
    yaxis2: { title: en ? 'Water Median (min)' : 'Su Medyan Süre (dk)', gridcolor: pal.grid },
    annotations: [
      { xref: 'paper', yref: 'paper', x: 0.21, y: 1.07, showarrow: false, font: { size: 12, color: isDark ? '#FBBF24' : '#B45309' }, text: `<b>${en ? 'Electricity Median' : 'Elektrik Medyan'}</b> (${diffLbl}: ${diffTxt('el_median_duration_min')})` },
      { xref: 'paper', yref: 'paper', x: 0.81, y: 1.07, showarrow: false, font: { size: 12, color: isDark ? '#38BDF8' : '#0369A1' }, text: `<b>${en ? 'Water Median' : 'Su Medyan'}</b> (${diffLbl}: ${diffTxt('su_median_duration_min')})` }
    ],
    margin: { t: 55, r: 25, b: 45, l: 60 }
  }), { responsive: true });

  // Chart 3: Top 15 Monthly per 100k (Electricity & Water)
  const topEl = [...D].sort((a, b) => num(b.el_monthly_per_100k) - num(a.el_monthly_per_100k)).slice(0, 15).reverse();
  const topSu = [...D].sort((a, b) => num(b.su_monthly_per_100k) - num(a.su_monthly_per_100k)).slice(0, 15).reverse();
  Plotly.newPlot('fig3Plot', [
    {
      type: 'bar', orientation: 'h', y: topEl.map(d => d.district), x: topEl.map(d => num(d.el_monthly_per_100k)),
      text: topEl.map(d => num(d.el_monthly_per_100k).toFixed(1)), textposition: 'outside',
      marker: { color: topEl.map(d => d.side === 'Europe' ? '#D97706' : '#0284C7') },
      xaxis: 'x1', yaxis: 'y1', showlegend: false, hovertemplate: '<b>%{y}</b><br>%{x:.1f} / 100k<extra></extra>'
    },
    {
      type: 'bar', orientation: 'h', y: topSu.map(d => d.district), x: topSu.map(d => num(d.su_monthly_per_100k)),
      text: topSu.map(d => num(d.su_monthly_per_100k).toFixed(1)), textposition: 'outside',
      marker: { color: topSu.map(d => d.side === 'Europe' ? '#D97706' : '#1E6B5C') },
      xaxis: 'x2', yaxis: 'y2', showlegend: false, hovertemplate: '<b>%{y}</b><br>%{x:.1f} / 100k<extra></extra>'
    }
  ], Object.assign({}, baseLayout, {
    grid: { rows: 1, columns: 2, pattern: 'independent' },
    xaxis:  { title: en ? 'Electricity: Monthly / 100k' : 'Elektrik: Aylık / 100k Kişi', gridcolor: pal.grid, range: [0, Math.max(...topEl.map(d => num(d.el_monthly_per_100k))) * 1.18] },
    xaxis2: { title: en ? 'Water: Monthly / 100k' : 'Su: Aylık / 100k Kişi', gridcolor: pal.grid, range: [0, Math.max(...topSu.map(d => num(d.su_monthly_per_100k))) * 1.22] },
    annotations: [
      { xref: 'paper', yref: 'paper', x: 0.20, y: 1.06, showarrow: false, font: { size: 12.2, color: isDark ? '#FBBF24' : '#B45309' }, text: en ? '<b>Electricity Top 15</b> (Amber: Europe, Blue: Asia)' : '<b>Elektrik Top 15</b> (Kehribar: Avrupa, Mavi: Asya)' },
      { xref: 'paper', yref: 'paper', x: 0.80, y: 1.06, showarrow: false, font: { size: 12.2, color: isDark ? '#34D399' : '#1E6B5C' }, text: en ? '<b>Water Top 15</b> (Amber: Europe, Green: Asia)' : '<b>Su Top 15</b> (Kehribar: Avrupa, Yeşil: Asya)' }
    ],
    margin: { t: 55, r: 30, b: 55, l: 108 }
  }), { responsive: true });

  // Chart 4: 9x9 Lower-Triangle Spearman Correlation Heatmap
  const keyX = LANG === 'tr' ? 'var_x_tr' : 'var_x_en';
  const vars = [...new Set((APP_DATA.corrMatrix || []).map(r => r[keyX]))];
  const n = vars.length;
  const z = Array.from({ length: n }, () => Array(n).fill(null));
  const txt = Array.from({ length: n }, () => Array(n).fill(''));
  const annots = [];

  (APP_DATA.corrMatrix || []).forEach(item => {
    const i = num(item.row_idx), j = num(item.col_idx);
    if (j <= i && i < n && j < n) {
      const rhoVal = num(item.spearman_rho);
      z[i][j] = rhoVal;
      txt[i][j] = `ρ = ${item.spearman_rho} (p = ${item.p_value})`;
      const txtCol = isDark
        ? (Math.abs(rhoVal) > 0.55 ? '#FFFFFF' : '#F1F5F9')
        : (Math.abs(rhoVal) > 0.45 ? '#FFFFFF' : '#182230');
      annots.push({
        x: vars[j], y: vars[i], text: String(item.label), showarrow: false,
        font: { size: 11, color: txtCol }
      });
    }
  });

  Plotly.newPlot('fig4Plot', [{
    type: 'heatmap', x: vars, y: vars, z, text: txt,
    colorscale: [[0, '#0284C7'], [0.5, pal.heatMid], [1, '#1E6B5C']],
    zmin: -1, zmax: 1,
    hoverongaps: false, hovertemplate: '<b>%{y} × %{x}</b><br>%{text}<extra></extra>',
    colorbar: { title: 'Spearman ρ' }
  }], Object.assign({}, baseLayout, {
    yaxis: { autorange: 'reversed', gridcolor: pal.grid },
    xaxis: { tickangle: -28, gridcolor: pal.grid },
    annotations: annots,
    margin: { t: 25, r: 40, b: 100, l: 135 }
  }), { responsive: true });
}

// ==================== TAB 3: COMPARE, MAHALLE & TESTS ====================

function renderDistrictComparison() {
  const a = DISTRICT_MAP[normalizeDistrict(document.getElementById('cmpDistA').value)];
  const b = DISTRICT_MAP[normalizeDistrict(document.getElementById('cmpDistB').value)];
  if (!a || !b) return;
  const en = LANG === 'en';
  const mn = en ? 'min' : 'dk', hr = en ? 'h' : 's';
  const el100kKey = EXCLUDE_ZERO_EL ? 'el_monthly_per_100k_gt0' : 'el_monthly_per_100k';
  const elMedKey  = EXCLUDE_ZERO_EL ? 'el_median_duration_min_gt0' : 'el_median_duration_min';
  const elCntKey  = EXCLUDE_ZERO_EL ? 'el_count_gt0' : 'el_outage_count';
  const elHrKey   = EXCLUDE_ZERO_EL ? 'el_total_duration_hr_gt0' : 'el_total_duration_hr';

  const items = [
    { title: 'TÜİK SES-2023', va: a.ses_2023_score, vb: b.ses_2023_score, unit: en ? 'pts' : 'puan' },
    { title: 'SEGE-2022', va: fmtNum(a.sege_2022_score), vb: fmtNum(b.sege_2022_score), unit: `(${en ? 'Tier' : 'Kad'} ${a.sege_tier}/${b.sege_tier})` },
    { title: en ? 'Population (2025)' : 'Nüfus (2025 ADNKS)', va: fmtNum(a.population_2025), vb: fmtNum(b.population_2025), unit: '' },
    { title: en ? 'Electricity Outages' : 'Elektrik Kesintisi', va: fmtNum(a[elCntKey]), vb: fmtNum(b[elCntKey]), unit: '' },
    { title: en ? 'Elec. / 100k-Mo' : 'Elektrik / 100k-Ay', va: fmtNum(a[el100kKey]), vb: fmtNum(b[el100kKey]), unit: en ? '/mo' : '/ay' },
    { title: en ? 'Elec. Median / Total' : 'Elektrik Medyan / Saat', va: `${fmtNum(a[elMedKey])} ${mn} (${fmtNum(a[elHrKey], 0)}${hr})`, vb: `${fmtNum(b[elMedKey])} ${mn} (${fmtNum(b[elHrKey], 0)}${hr})`, unit: '' },
    { title: en ? 'Water Outages / Hours' : 'Su Kesintisi / Saat', va: `${fmtNum(a.su_outage_count)} (${fmtNum(a.su_total_duration_hr, 0)}${hr})`, vb: `${fmtNum(b.su_outage_count)} (${fmtNum(b.su_total_duration_hr, 0)}${hr})`, unit: '' },
    { title: en ? 'Water / 100k-Mo & Median' : 'Su / 100k-Ay & Medyan', va: `${fmtNum(a.su_monthly_per_100k)} • ${fmtNum(a.su_median_duration_min)} ${mn}`, vb: `${fmtNum(b.su_monthly_per_100k)} • ${fmtNum(b.su_median_duration_min)} ${mn}`, unit: '' }
  ];

  document.getElementById('cmpGrid').innerHTML = items.map(it => `
    <div class="cmp-box">
      <div class="m-title">${escHtml(it.title)}</div>
      <div class="cmp-row"><span class="cmp-dist-a">${escHtml(a.district)}:</span><b>${escHtml(it.va)} ${escHtml(it.unit)}</b></div>
      <div class="cmp-row"><span class="cmp-dist-b">${escHtml(b.district)}:</span><b>${escHtml(it.vb)} ${escHtml(it.unit)}</b></div>
    </div>
  `).join('');
}

function openDistrictInWaterMode(distName) {
  setLayer('su_monthly_per_100k');
  switchTab('mapView', document.getElementById('tabBtn1'));
  setTimeout(() => selectDistrict(distName, true), 120);
}

function renderMahalleTable() {
  const q = normalizeDistrict(document.getElementById('mahalleSearch').value);
  const rows = (APP_DATA.suMahalle ? APP_DATA.suMahalle.rows : [])
    .filter(r => !q || normalizeDistrict(r[0]).includes(q) || normalizeDistrict(r[1]).includes(q))
    .slice(0, 200);
  const tbody = document.getElementById('mahalleTbody');
  tbody.innerHTML = rows.map(r => `
    <tr style="cursor:pointer" data-dist="${escHtml(r[0])}">
      <td class="td-accent">${escHtml(r[0])}</td>
      <td>${escHtml(r[1])}</td>
      <td><b>${fmtNum(r[2])}</b></td>
      <td>${fmtNum(r[3])}</td>
      <td>${fmtNum(r[4])}</td>
    </tr>
  `).join('');
  tbody.querySelectorAll('tr').forEach(tr => {
    tr.addEventListener('click', () => openDistrictInWaterMode(tr.dataset.dist));
  });
}

function renderStatsTable() {
  const sec = document.getElementById('statSectionFilter').value;
  const rows = (APP_DATA.statsSummary || []).filter(r => !sec || r.Bolum === sec);
  document.getElementById('statsTbody').innerHTML = rows.map(r => `
    <tr>
      <td><b>${escHtml(statLabel(r.Bolum))}</b></td>
      <td>${escHtml(statLabel(r.Gosterge))}</td>
      <td>${escHtml(r.Metrik_1)}</td>
      <td>${escHtml(r.Metrik_2)}</td>
      <td><span class="${r.Anlamli === 'Evet' ? 'pill-yes' : 'pill-no'}">${escHtml(statLabel(r.Anlamli))}</span></td>
    </tr>
  `).join('');
}

// ==================== TAB 4: LIVE & UPCOMING OUTAGES ====================

async function fetchLiveData(forceRefresh) {
  const btn = document.getElementById('btnRefreshLive');
  const msg = document.getElementById('liveCooldownMsg');
  if (forceRefresh) {
    btn.disabled = true;
    btn.textContent = LANG === 'tr' ? 'Çekiliyor...' : 'Fetching...';
    msg.textContent = LANG === 'tr' ? 'Canlı kaynaklar sorgulanıyor...' : 'Querying live feeds...';
  }
  try {
    const res = forceRefresh
      ? await fetch('/api/live/refresh', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ force: true }) })
      : await fetch('/api/live');
    const data = await res.json();
    LIVE_DATA = data;
    if (forceRefresh) {
      msg.textContent = data.cooldownNote || '';
      showToast(LANG === 'tr' ? 'Canlı kesinti akışı güncellendi!' : 'Live feed updated!');
    }
    renderLiveView();
  } catch (err) {
    if (forceRefresh) msg.textContent = 'Bağlantı hatası: ' + err.message;
  } finally {
    if (forceRefresh) {
      btn.disabled = false;
      btn.textContent = LANG === 'tr' ? '↻ Şimdi Yenile' : '↻ Refresh Now';
    }
  }
}

async function submitCustomUrl() {
  const urlEl = document.getElementById('customUrlInput');
  const lblEl = document.getElementById('customLabelInput');
  const catEl = document.getElementById('customCatSelect');
  const btn = document.getElementById('btnAddCustomUrl');
  const urlVal = urlEl.value.trim();
  if (!/^https?:\/\/\S+$/i.test(urlVal)) {
    showToast('Lütfen http:// veya https:// ile başlayan geçerli bir URL girin.');
    return;
  }
  btn.disabled = true;
  btn.textContent = '...';
  try {
    const res = await fetch('/api/custom-sources', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url: urlVal, label: lblEl.value.trim(), category: catEl.value })
    });
    const data = await res.json();
    if (!data.ok) {
      showToast(data.error || 'Link eklenemedi.');
      return;
    }
    LIVE_DATA = data;
    urlEl.value = '';
    lblEl.value = '';
    showToast(data.cooldownNote || 'Özel kaynak eklendi!');
    renderLiveView();
  } catch (err) {
    showToast('Hata: ' + err.message);
  } finally {
    btn.disabled = false;
    btn.textContent = LANG === 'tr' ? '+ Ekle & Çek' : '+ Add & Fetch';
  }
}

async function deleteCustomSource(id) {
  try {
    const res = await fetch('/api/custom-sources?id=' + encodeURIComponent(id), { method: 'DELETE' });
    const data = await res.json();
    if (data.ok) {
      LIVE_DATA = data;
      showToast('Özel kaynak kaldırıldı.');
      renderLiveView();
    }
  } catch (e) {}
}

function setLiveCat(cat) {
  LIVE_CAT_FILTER = cat;
  ['liveCatAll', 'liveCatEl', 'liveCatSu'].forEach(id => document.getElementById(id).classList.remove('active'));
  document.getElementById(cat === 'all' ? 'liveCatAll' : cat === 'Elektrik' ? 'liveCatEl' : 'liveCatSu').classList.add('active');
  renderLiveView();
}

function setLiveType(typ) {
  LIVE_TYPE_FILTER = typ;
  ['liveTypeAll', 'liveTypePlan', 'liveTypeAnlik'].forEach(id => document.getElementById(id).classList.remove('active'));
  document.getElementById(typ === 'all' ? 'liveTypeAll' : typ === 'Gelecek / Planlı' ? 'liveTypePlan' : 'liveTypeAnlik').classList.add('active');
  renderLiveView();
}

function openDistrictFromNews(distName, category) {
  if (category === 'Su') setLayer('su_monthly_per_100k');
  else if (category === 'Elektrik') setLayer('el_monthly_per_100k');
  switchTab('mapView', document.getElementById('tabBtn1'));
  setTimeout(() => selectDistrict(distName, category === 'Su'), 120);
}

function renderLiveView() {
  const live = LIVE_DATA;
  const dot = document.getElementById('liveDot');
  const metaEl = document.getElementById('liveMetaTxt');
  if (!live) {
    if (dot) dot.classList.add('off');
    return;
  }

  dot.classList.toggle('off', !live.triggerActive);
  metaEl.innerHTML = LANG === 'en'
    ? `15-min Auto Cycle: <b style="color:var(--emerald);">ACTIVE</b> &nbsp;•&nbsp; Last Fetch: <b>${escHtml(live.lastRunAt)}</b> &nbsp;•&nbsp; Next: <b>${escHtml(live.nextRunAt)}</b>`
    : `15 dk Otomatik Akış: <b style="color:var(--emerald);">AKTİF</b> &nbsp;•&nbsp; Son Çekim: <b>${escHtml(live.lastRunAt)}</b> &nbsp;•&nbsp; Sonraki: <b>${escHtml(live.nextRunAt)}</b>`;

  const chipsEl = document.getElementById('customSourcesChips');
  const customs = live.customSources || [];
  chipsEl.innerHTML = customs.map(c =>
    `<span class="custom-chip"><b>${escHtml(c.name)}</b> (${escHtml(c.kategori)}) <button data-id="${escHtml(c.id)}" title="Sil">×</button></span>`
  ).join('');
  chipsEl.querySelectorAll('button').forEach(b => {
    b.addEventListener('click', () => deleteCustomSource(b.dataset.id));
  });

  const strip = document.getElementById('liveSourceStrip');
  strip.innerHTML = (live.sourceStatuses || []).map(st => {
    const cls = st.status === 'OK' ? 'src-ok' : (st.status === 'ENGEL' ? 'src-warn' : 'src-err');
    return `<div class="src-card">
      <div class="src-top">
        <span class="src-name">${escHtml(st.name)}</span>
        <span class="${cls}">HTTP ${st.httpCode} • ${escHtml(st.status)}</span>
      </div>
      <div class="src-note"><span class="src-cnt">${st.count}</span> kayıt • ${escHtml(st.note)}</div>
    </div>`;
  }).join('');

  const distVal = document.getElementById('liveDistrictFilter').value;
  const distNorm = normalizeDistrict(distVal);
  const qNorm = normalizeDistrict(document.getElementById('liveSearchInput').value);

  const filteredNews = (live.news || []).filter(n => {
    if (LIVE_CAT_FILTER !== 'all' && n.kategori !== LIVE_CAT_FILTER) return false;
    if (LIVE_TYPE_FILTER !== 'all' && n.tip !== LIVE_TYPE_FILTER) return false;
    if (distNorm && !normalizeDistrict(n.ilceler + ' ' + n.baslik).includes(distNorm)) return false;
    if (qNorm && !normalizeDistrict(n.baslik + ' ' + n.ilceler + ' ' + n.kaynak_medya).includes(qNorm)) return false;
    return true;
  });

  const newsEl = document.getElementById('liveNewsList');
  if (filteredNews.length === 0) {
    newsEl.innerHTML = `<div class="empty-box">${LANG === 'en' ? 'No matching outage news.' : 'Eşleşen kesinti haberi bulunamadı.'}</div>`;
  } else {
    newsEl.innerHTML = filteredNews.map(n => {
      const catCls = n.kategori === 'Elektrik' ? 'nb-el' : 'nb-su';
      const tipCls = n.tip === 'Gelecek / Planlı' ? 'nb-plan' : 'nb-anlik';
      const distTags = String(n.ilceler || '').split(',').map(s => s.trim()).filter(Boolean).slice(0, 6).map(d => {
        if (DISTRICT_MAP[normalizeDistrict(d)]) {
          return `<button class="nb-dist" data-dist="${escHtml(d)}" data-cat="${escHtml(n.kategori)}" title="Haritada aç">${escHtml(d)}</button>`;
        }
        return `<span class="nb-dist" style="cursor:default;">${escHtml(d)}</span>`;
      }).join('');
      return `<div class="news-card">
        <div class="news-badges">
          <span class="${catCls}">${escHtml(n.kategori)}</span>
          <span class="${tipCls}">${escHtml(n.tip)}</span>
          ${distTags}
        </div>
        <a class="news-title" href="${escHtml(n.link)}" target="_blank" rel="noopener">${escHtml(n.baslik)} ↗</a>
        <div class="news-foot">
          <span>${LANG === 'en' ? 'Source' : 'Kaynak'}: <b>${escHtml(n.kaynak_medya)}</b></span>
          <span><b>${escHtml(n.yayin_tarihi)}</b></span>
        </div>
      </div>`;
    }).join('');
    newsEl.querySelectorAll('button.nb-dist').forEach(btn => {
      btn.addEventListener('click', () => openDistrictFromNews(btn.dataset.dist, btn.dataset.cat));
    });
  }

  const activeBox = document.getElementById('liveActiveBox');
  const activeList = (live.activeOutages || []).filter(o => {
    if (LIVE_CAT_FILTER !== 'all' && o.kategori !== LIVE_CAT_FILTER) return false;
    if (distNorm && normalizeDistrict(o.ilce) !== distNorm) return false;
    if (qNorm && !normalizeDistrict(o.ilce + ' ' + o.mahalle + ' ' + o.sebep).includes(qNorm)) return false;
    return true;
  });
  if (activeList.length === 0) {
    activeBox.innerHTML = `<div class="empty-box">${LANG === 'en' ? 'No active utility table records right now.' : 'Şu an aktif tablo kaydı yok.'}</div>`;
  } else {
    activeBox.innerHTML = `<div class="table-scroll" style="max-height:580px;"><table>
      <thead><tr><th>Durum</th><th>İlçe / Mahalle</th><th>Sebep</th><th>Saat</th></tr></thead>
      <tbody>${activeList.map(o => `
        <tr style="cursor:pointer" data-dist="${escHtml(o.ilce)}">
          <td><span class="${o.durum === 'Aktif' ? 'nb-anlik' : 'pill-yes'}">${escHtml(o.durum)}</span></td>
          <td><b class="td-accent">${escHtml(o.ilce)}</b><br><span style="color:var(--muted);font-size:11px;">${escHtml(o.mahalle)}</span></td>
          <td>${escHtml(o.sebep)}</td>
          <td style="font-size:11px;">${escHtml(o.baslangic)}<br>${escHtml(o.tahmini_bitis)}</td>
        </tr>
      `).join('')}</tbody>
    </table></div>`;
    activeBox.querySelectorAll('tbody tr').forEach(tr => {
      tr.addEventListener('click', () => openDistrictInWaterMode(tr.dataset.dist));
    });
  }

  const pkgs = live.ibbDatasets || [];
  document.getElementById('liveCkanTbody').innerHTML = pkgs.length === 0
    ? '<tr><td colspan="4" style="color:var(--muted);">Veri yok.</td></tr>'
    : pkgs.map(p => `<tr>
        <td><a href="${escHtml(p.url)}" target="_blank" rel="noopener" class="td-accent" style="text-decoration:none;">${escHtml(p.title)} ↗</a></td>
        <td>${escHtml(p.org)}</td>
        <td>${escHtml(p.modified)}</td>
        <td><b>${p.resources}</b></td>
      </tr>`).join('');

  const logs = live.logs || [];
  document.getElementById('liveLogTbody').innerHTML = logs.length === 0
    ? '<tr><td colspan="6" style="color:var(--muted);">Log yok.</td></tr>'
    : logs.map(l => {
        const cls = l.durum === 'OK' ? 'src-ok' : (l.durum === 'ENGEL' ? 'src-warn' : 'src-err');
        return `<tr>
          <td style="white-space:nowrap;">${escHtml(l.zaman)}</td>
          <td>${escHtml(l.kaynak)}</td>
          <td><b>${escHtml(l.http_kod)}</b></td>
          <td><span class="${cls}">${escHtml(l.durum)}</span></td>
          <td><b>${escHtml(l.kayit_sayisi)}</b></td>
          <td>${escHtml(l.not)}</td>
        </tr>`;
      }).join('');
}

// Periodic 15-min frontend sync with backend cache
setInterval(() => fetchLiveData(false), 15 * 60 * 1000);

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', boot);
} else {
  boot();
}
