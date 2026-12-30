import concurrent.futures
import datetime
import email.utils
import hashlib
import html
import ipaddress
import json
import mimetypes
import os
import re
import socket
import threading
import time
import urllib.parse
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import requests

ROOT = os.path.dirname(os.path.abspath(__file__))
PUBLIC_DIR = os.path.join(ROOT, "public")
CACHE_DIR = os.path.join(ROOT, "cache")
MAHALLE_CACHE_DIR = os.path.join(CACHE_DIR, "mahalle")
CUSTOM_SOURCES_FILE = os.path.join(CACHE_DIR, "custom_sources.json")
LIVE_STATE_FILE = os.path.join(CACHE_DIR, "live_state.json")

os.makedirs(MAHALLE_CACHE_DIR, exist_ok=True)

PORT = int(os.environ.get("PORT", "8050"))
LIVE_INTERVAL_MIN = 15
LIVE_INTERVAL_SEC = LIVE_INTERVAL_MIN * 60
LIVE_GUARD_SEC = 10

ISTANBUL_39 = [
    "Adalar", "Arnavutköy", "Ataşehir", "Avcılar", "Bağcılar", "Bahçelievler", "Bakırköy",
    "Başakşehir", "Bayrampaşa", "Beşiktaş", "Beykoz", "Beylikdüzü", "Beyoğlu", "Büyükçekmece",
    "Çatalca", "Çekmeköy", "Esenler", "Esenyurt", "Eyüpsultan", "Fatih", "Gaziosmanpaşa",
    "Güngören", "Kadıköy", "Kağıthane", "Kartal", "Küçükçekmece", "Maltepe", "Pendik",
    "Sancaktepe", "Sarıyer", "Silivri", "Sultanbeyli", "Sultangazi", "Şile", "Şişli",
    "Tuzla", "Ümraniye", "Üsküdar", "Zeytinburnu",
]

OVERPASS_MIRRORS = [
    "https://overpass-api.de/api/interpreter",
    "https://overpass.kumi.systems/api/interpreter",
    "https://maps.mail.ru/osm/tools/overpass/api/interpreter",
]

HTTP_HEADERS = {
    "User-Agent": (
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
        "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36"
    ),
    "Accept": "application/rss+xml, application/xml, application/json, text/html;q=0.9, */*;q=0.8",
    "Accept-Language": "tr-TR,tr;q=0.9,en;q=0.8",
}

LIVE_LOCK = threading.Lock()
LIVE_STATE = {
    "ok": True,
    "intervalMin": LIVE_INTERVAL_MIN,
    "triggerActive": True,
    "lastRunMs": 0,
    "lastRunAt": "Henüz çekilmedi",
    "nextRunAt": "Başlatılıyor...",
    "sourceStatuses": [],
    "ibbDatasets": [],
    "customSources": [],
    "activeOutages": [],
    "news": [],
    "logs": [],
}


def now_ist():
    return datetime.datetime.now()


def fmt_dt(dt=None):
    return (dt or now_ist()).strftime("%Y-%m-%d %H:%M")


def norm_tr(text):
    if not text:
        return ""
    s = str(text).strip()
    rep = {
        "İ": "I", "ı": "i", "Ğ": "G", "ğ": "g", "Ü": "U", "ü": "u",
        "Ş": "S", "ş": "s", "Ö": "O", "ö": "o", "Ç": "C", "ç": "c",
    }
    for k, v in rep.items():
        s = s.replace(k, v)
    s = re.sub(r"[^A-Z0-9]", "", s.upper())
    if s == "EYUP":
        s = "EYUPSULTAN"
    return s


def norm_tr_words(text):
    if not text:
        return " "
    s = str(text)
    rep = {
        "İ": "I", "ı": "I", "Ğ": "G", "ğ": "G", "Ü": "U", "ü": "U",
        "Ş": "S", "ş": "S", "Ö": "O", "ö": "O", "Ç": "C", "ç": "C",
    }
    for k, v in rep.items():
        s = s.replace(k, v)
    s = re.sub(r"[^A-Z0-9]+", " ", s.upper())
    return " " + s.strip() + " "


def short_hash(s):
    return hashlib.md5(str(s).encode("utf-8", errors="ignore")).hexdigest()[:12]


def strip_html(s):
    if not s:
        return ""
    txt = re.sub(r"<script\b[^>]*>[\s\S]*?</script>", " ", str(s), flags=re.I)
    txt = re.sub(r"<style\b[^>]*>[\s\S]*?</style>", " ", txt, flags=re.I)
    txt = re.sub(r"<[^>]+>", " ", txt)
    txt = html.unescape(txt).replace("\xa0", " ")
    return re.sub(r"\s+", " ", txt).strip()


def lower_tr(text):
    if not text:
        return ""
    return str(text).replace("İ", "i").replace("I", "ı").lower()


NEGATIVE_TITLE_RE = re.compile(
    r"(?:"
    r"\bdiploma\w*|\büniversite\w*|\byök\b|\byök'\w*|"
    r"\bsoruşturma\w*|\biddianame\w*|\bdava(?:sı|da|dan|ya|lar\w*)?\b|\bmahkeme\w*|"
    r"\btutukl\w*|\bgözaltı\w*|\bcezaev\w*|\btahliye\w*|"
    r"\bseçim\w*|\banket\w*|\bmiting\w*|\bistifa\w*|\batama(?:sı|lar\w*)?\b|"
    r"\bderbi\w*|\bmaç(?:ı|ta|tan|a|lar\w*|ında)?\b|\bgol(?:ü|ler\w*)?\b|\btransfer\w*|"
    r"\bdolar\w*|\beuro\w*|\baltın\b|\bborsa\w*|\bkripto\w*|\benflasyon\w*|\bfaiz\w*|"
    r"\bdeprem\w*|\bkaza(?:sı|da|dan|lar\w*)?\b|\bcinayet\w*|\buçuş\w*"
    r")",
    flags=re.UNICODE,
)

EXPLICIT_OUTAGE_TITLE_RE = re.compile(
    r"(?:"
    r"\bELEKTRIK\s+KESINTI\w*\b|"
    r"\bSU\s+KESINTI\w*\b|"
    r"\bSULAR\s+KESIL\w*\b|"
    r"\bELEKTRIKLER\s+KESIL\w*\b|"
    r"\bPLANLI\s+(?:ELEKTRIK\s+|SU\s+)?KESINTI\w*\b|"
    r"\bPLANLI\s+BAKIM\w*\b|"
    r"\bARIZA\s+CALISMA\w*\b|"
    r"\bSEBEKE\s+(?:HATTI\s+)?ARIZA\w*\b|"
    r"\bISALE\s+HATTI\w*\b|"
    r"\bSU\s+VERILEMEYECEK\b|"
    r"\bELEKTRIK\s+VERILEMEYECEK\b|"
    r"\bENERJI\s+KESINTI\w*\b|"
    r"\bKESINTI(?:SI|LERI)?\s+LISTESI\b|"
    r"\bKESINTI(?:SI)?\s+YASANACAK\b"
    r")"
)

UTILITY_TOKEN_RE = re.compile(r"\b(?:ISKI|BEDAS|AYEDAS)\b")
UTILITY_EVENT_TOKEN_RE = re.compile(r"\b(?:KESINTI\w*|ARIZA\w*|BAKIM\w*|SULAR|SULARIN|SULARI)\b")
ISTANBUL_TOKEN_RE = re.compile(r"\bISTANBUL\w*\b")

OTHER_PROVINCES_RE = re.compile(
    r"\b(?:"
    r"ANKARA\w*|IZMIR\w*|BURSA\w*|ANTALYA\w*|ADANA\w*|KONYA\w*|GAZIANTEP\w*|"
    r"KOCAELI\w*|SAKARYA\w*|TEKIRDAG\w*|MERSIN\w*|DIYARBAKIR\w*|KAYSERI\w*|"
    r"ESKISEHIR\w*|SAMSUN\w*|TRABZON\w*|DENIZLI\w*|MALATYA\w*|ERZURUM\w*|"
    r"VAN\w*|MANISA\w*|BALIKESIR\w*|AYDIN\w*|MUGLA\w*|HATAY\w*|SANLIURFA\w*|"
    r"ASKI|IZSU|BUSKI|MESKI|TEDAS|MEDAS|SEDAS|TREDAS|UEDAS|GDZ|TOROSLAR"
    r")\b"
)

WATER_CATEGORY_RE = re.compile(
    r"\b(?:ISKI|SU|SULAR|SULARIN|SULARI|SUYUN|ISALE)\b|"
    r"\bSU\s+KESINTI\w*\b|\bSU\s+ARIZA\w*\b|\bSEBEKE\s+HATTI\w*\b"
)

CUSTOM_OUTAGE_KW_RE = re.compile(
    r"\b(?:KESINTI\w*|ARIZA\w*|ELEKTRIK\w*|ISKI|BEDAS|AYEDAS|SU|SULAR)\b"
)


def extract_districts(text):
    upper = norm_tr_words(text)
    found = []
    for dist in ISTANBUL_39:
        key = norm_tr(dist)
        if f" {key} " in upper or (key == "EYUPSULTAN" and " EYUP " in upper):
            found.append(dist)
    return found


def detect_category(text, fallback="Otomatik"):
    if fallback in ("Elektrik", "Su"):
        return fallback
    w = norm_tr_words(text)
    if WATER_CATEGORY_RE.search(w):
        return "Su"
    return "Elektrik"


def classify_news_type(text):
    w = norm_tr_words(text)
    if re.search(
        r"\b(?:PLANLI|YARIN|YASANACAK|KESILECEK|UYARI|UYARDI|BAKIM\w*|CALISMA\w*|"
        r"ILCELERDE|LISTESI|DUYURDU|SAATLERI|SAATLERDE|PROGRAMI)\b",
        w,
    ):
        return "Gelecek / Planlı"
    return "Anlık / Arıza"


def is_istanbul_outage_relevant(title, desc=""):
    if not title:
        return False
    clean_title = str(title).strip()
    dash_idx = clean_title.rfind(" - ")
    if dash_idx > 20:
        clean_title = clean_title[:dash_idx].strip()

    # 1) Negative exclusion check on title (Turkish-aware word boundaries)
    t_low = lower_tr(clean_title)
    if NEGATIVE_TITLE_RE.search(t_low):
        return False

    # 2) Title must contain explicit outage/fault phrase OR full-word utility + outage event
    t_words = norm_tr_words(clean_title)
    has_explicit_phrase = bool(EXPLICIT_OUTAGE_TITLE_RE.search(t_words))
    has_utility_combo = bool(UTILITY_TOKEN_RE.search(t_words) and UTILITY_EVENT_TOKEN_RE.search(t_words))
    if not (has_explicit_phrase or has_utility_combo):
        return False

    # 3) Istanbul context check across title + description (reject other provinces if Istanbul absent)
    full_text = f"{clean_title} {desc or ''}"
    full_words = norm_tr_words(full_text)
    title_has_ist = bool(
        ISTANBUL_TOKEN_RE.search(t_words)
        or UTILITY_TOKEN_RE.search(t_words)
        or len(extract_districts(clean_title)) > 0
    )
    full_has_ist = title_has_ist or bool(
        ISTANBUL_TOKEN_RE.search(full_words)
        or UTILITY_TOKEN_RE.search(full_words)
        or len(extract_districts(full_text)) > 0
    )
    if not full_has_ist:
        return False

    # If title explicitly names another province/utility without mentioning Istanbul/utility/39 districts in title, exclude
    if not title_has_ist and OTHER_PROVINCES_RE.search(t_words):
        return False

    return True


def format_rss_date(raw):
    if not raw:
        return ""
    s = str(raw).strip()
    try:
        dt = email.utils.parsedate_to_datetime(s)
        if dt.tzinfo is not None:
            dt = dt.astimezone(datetime.timezone(datetime.timedelta(hours=3)))
        return dt.strftime("%Y-%m-%d %H:%M")
    except Exception:
        pass
    try:
        iso = s.replace("Z", "+00:00")
        dt = datetime.datetime.fromisoformat(iso)
        if dt.tzinfo is not None:
            dt = dt.astimezone(datetime.timezone(datetime.timedelta(hours=3)))
        return dt.strftime("%Y-%m-%d %H:%M")
    except Exception:
        return s[:22]


def extract_xml_tag(block, tag):
    m = re.search(rf"<{tag}\b[^>]*>([\s\S]*?)</{tag}>", block, flags=re.I)
    if not m:
        return ""
    val = re.sub(r"<!\[CDATA\[([\s\S]*?)\]\]>", r"\1", m.group(1))
    return html.unescape(val).strip()


def build_news_record(raw_title, link, pub_raw, source_name, desc, kategori, now_str):
    if not raw_title or not link:
        return None
    clean_title = html.unescape(raw_title).strip()
    dash_idx = clean_title.rfind(" - ")
    if dash_idx > 20:
        clean_title = clean_title[:dash_idx].strip()
    full_text = f"{clean_title} {desc}"
    dists = extract_districts(full_text)
    return {
        "haber_id": short_hash(f"{kategori}|{clean_title.lower()}"),
        "kategori": kategori,
        "tip": classify_news_type(full_text),
        "ilceler": ", ".join(dists) if dists else "İstanbul Geneli",
        "baslik": clean_title[:240],
        "kaynak_medya": html.unescape(source_name or "Haber Akışı").strip(),
        "yayin_tarihi": format_rss_date(pub_raw) or now_str,
        "link": link.strip(),
        "cekilme_zamani": now_str,
    }


def parse_feed_xml(xml_str, default_cat, filter_keywords, now_str, source_override=None):
    if not xml_str or ("<item" not in xml_str.lower() and "<entry" not in xml_str.lower()):
        return [], "Akış içinde <item>/<entry> bulunamadı"
    blocks = re.findall(r"<(?:item|entry)\b[\s\S]*?</(?:item|entry)>", xml_str, flags=re.I)
    out = []
    for blk in blocks[:35]:
        raw_title = extract_xml_tag(blk, "title")
        link = extract_xml_tag(blk, "link")
        if not link:
            hm = re.search(r'<link[^>]*href=["\']([^"\']+)["\']', blk, flags=re.I)
            if hm:
                link = hm.group(1)
        pub_raw = (
            extract_xml_tag(blk, "pubDate")
            or extract_xml_tag(blk, "published")
            or extract_xml_tag(blk, "updated")
        )
        src_name = source_override or extract_xml_tag(blk, "source") or "Haber Akışı"
        desc = strip_html(extract_xml_tag(blk, "description") or extract_xml_tag(blk, "summary"))
        if not raw_title or not link:
            continue
        full_text = f"{raw_title} {desc}"
        if filter_keywords and not is_istanbul_outage_relevant(raw_title, desc):
            continue
        rec = build_news_record(
            raw_title, link, pub_raw, src_name, desc, detect_category(full_text, default_cat), now_str
        )
        if rec:
            out.append(rec)
    note = f"RSS akışından {len(out)} haber okundu" if out else "Eşleşen kesinti haberi yok"
    return out, note


def parse_iski_html(html_str, page_url, now_str, source_label="İSKİ Resmi"):
    if not html_str:
        return "BOS", [], "Boş yanıt döndü"
    low = html_str.lower()
    if ("cloudflare" in low and "just a moment" in low) or "access denied" in low:
        return "ENGEL", [], "Bot koruması (Cloudflare/WAF) aktif — üstteki resmi linkten açın"

    items = []
    for tr in re.findall(r"<tr[\s\S]*?</tr>", html_str, flags=re.I):
        cells = [strip_html(c) for c in re.findall(r"<td[^>]*>([\s\S]*?)</td>", tr, flags=re.I)]
        if len(cells) >= 3:
            dists = extract_districts(" ".join(cells))
            if dists:
                ilce = dists[0]
                mahalle = cells[1] or "Belirtilmedi"
                sebep = cells[2] or "Su kesintisi / arıza"
                baslangic = cells[3] if len(cells) > 3 and cells[3] else now_str
                bitis = cells[4] if len(cells) > 4 and cells[4] else "Belirtilmedi"
                items.append({
                    "kayit_id": short_hash(f"ISKI|{ilce}|{mahalle}|{baslangic}"),
                    "kaynak": source_label,
                    "kategori": "Su",
                    "durum": "Aktif",
                    "ilce": ilce,
                    "mahalle": mahalle[:140],
                    "sebep": sebep[:180],
                    "baslangic": baslangic[:40],
                    "tahmini_bitis": bitis[:40],
                    "link": page_url,
                    "ilk_gorulme": now_str,
                    "son_gorulme": now_str,
                })

    if items:
        return "OK", items, f"{len(items)} aktif İSKİ kaydı yakalandı"
    if any(p in low for p in ("kesinti bulunmamakt", "arıza bulunmamakt", "ariza bulunmamakt")):
        return "OK", [], "İSKİ ekranında şu an aktif su kesintisi yok"
    return "OK", [], "HTTP 200 erişildi (dinamik JS tablo veya 0 aktif kayıt)"


def parse_ibb_ckan(json_str):
    out = []
    try:
        parsed = json.loads(json_str)
        pkgs = (parsed.get("result") or {}).get("results") or []
        for p in pkgs:
            mod = str(p.get("metadata_modified") or "")[:16].replace("T", " ")
            org = (p.get("organization") or {}).get("title") or "İBB Açık Veri"
            out.append({
                "title": p.get("title") or p.get("name") or "İBB Veri Seti",
                "org": org,
                "modified": mod,
                "resources": len(p.get("resources") or []),
                "url": "https://data.ibb.gov.tr/dataset/" + str(p.get("name") or ""),
            })
    except Exception:
        pass
    return out


def parse_universal_custom(body, page_url, source_label, default_cat, now_str):
    trimmed = (body or "").strip()
    clean_src = re.sub(r"^\[Özel\]\s*", "", source_label)
    news, outages = [], []

    if "<item" in trimmed.lower() or "<entry" in trimmed.lower():
        rss_items, _ = parse_feed_xml(trimmed, default_cat, False, now_str, source_override=clean_src)
        return rss_items, [], f"Özel RSS/Atom akışından {len(rss_items)} kayıt okundu"

    if trimmed.startswith("{") or trimmed.startswith("["):
        try:
            data = json.loads(trimmed)
            arr = (
                data
                if isinstance(data, list)
                else (
                    data.get("items")
                    or data.get("results")
                    or data.get("data")
                    or data.get("list")
                    or data.get("kesintiler")
                    or (data.get("result") or {}).get("results")
                    or []
                )
            )
            if isinstance(arr, list):
                for obj in arr[:40]:
                    if not isinstance(obj, dict):
                        continue
                    title = str(
                        obj.get("title")
                        or obj.get("baslik")
                        or obj.get("sebep")
                        or obj.get("aciklama")
                        or obj.get("description")
                        or obj.get("name")
                        or ""
                    ).strip()
                    if len(title) < 5:
                        continue
                    dist_raw = str(obj.get("ilce") or obj.get("district") or obj.get("ilce_adi") or title)
                    dists = extract_districts(f"{dist_raw} {title}")
                    link = str(obj.get("link") or obj.get("url") or page_url).strip()
                    news.append({
                        "haber_id": short_hash(f"JSON|{title.lower()}"),
                        "kategori": detect_category(title, default_cat),
                        "tip": classify_news_type(title),
                        "ilceler": ", ".join(dists) if dists else "İstanbul Geneli",
                        "baslik": title[:220],
                        "kaynak_medya": clean_src,
                        "yayin_tarihi": format_rss_date(obj.get("pubDate") or obj.get("date") or obj.get("tarih")) or now_str,
                        "link": link,
                        "cekilme_zamani": now_str,
                    })
            return news, outages, f"Özel JSON kaynağından {len(news)} kayıt okundu"
        except Exception:
            pass

    _, iski_items, _ = parse_iski_html(trimmed, page_url, now_str, source_label=clean_src)
    outages.extend(iski_items)

    seen_titles = set()
    origin_m = re.match(r"^(https?://[^/]+)", page_url, flags=re.I)
    origin = origin_m.group(1) if origin_m else ""
    for href, inner in re.findall(r'<a\b[^>]*href=["\']([^"\']+)["\'][^>]*>([\s\S]*?)</a>', trimmed, flags=re.I):
        if len(news) >= 30:
            break
        txt = strip_html(inner)
        if len(txt) < 18 or len(txt) > 220 or txt in seen_titles:
            continue
        w_txt = norm_tr_words(txt)
        has_kw = bool(CUSTOM_OUTAGE_KW_RE.search(w_txt))
        dists = extract_districts(txt)
        if not has_kw and not dists:
            continue
        seen_titles.add(txt)
        link = href.strip()
        if link.startswith("/"):
            link = origin + link
        elif not re.match(r"^https?://", link, flags=re.I):
            link = page_url
        news.append({
            "haber_id": short_hash(f"HTML|{txt.lower()}"),
            "kategori": detect_category(txt, default_cat),
            "tip": classify_news_type(txt),
            "ilceler": ", ".join(dists) if dists else "İstanbul Geneli",
            "baslik": txt,
            "kaynak_medya": clean_src,
            "yayin_tarihi": now_str,
            "link": link,
            "cekilme_zamani": now_str,
        })

    return news, outages, f"Özel HTML sayfasından {len(news)} haber + {len(outages)} tablo kaydı bulundu"


def build_gnews_url(query):
    return (
        "https://news.google.com/rss/search?q="
        + urllib.parse.quote(query)
        + "&hl=tr&gl=TR&ceid=TR:tr"
    )


def get_default_sources():
    return [
        {
            "id": "gnews_bedas",
            "name": "BEDAŞ / Avrupa Elektrik (Google News RSS)",
            "kategori": "Elektrik",
            "urls": [
                build_gnews_url("İstanbul BEDAŞ elektrik kesintisi when:7d"),
                build_gnews_url("İstanbul elektrik kesintisi planlı when:7d"),
            ],
            "type": "rss",
            "filterOutageKeywords": True,
        },
        {
            "id": "gnews_ayedas",
            "name": "AYEDAŞ / Asya Elektrik (Google News RSS)",
            "kategori": "Elektrik",
            "urls": [
                build_gnews_url("İstanbul AYEDAŞ elektrik kesintisi when:7d"),
                build_gnews_url("Anadolu yakası elektrik kesintisi when:7d"),
            ],
            "type": "rss",
            "filterOutageKeywords": True,
        },
        {
            "id": "gnews_iski",
            "name": "İSKİ / Su Kesintileri (Google News RSS)",
            "kategori": "Su",
            "urls": [
                build_gnews_url("İstanbul İSKİ su kesintisi when:7d"),
                build_gnews_url("İstanbul su kesintisi when:7d"),
            ],
            "type": "rss",
            "filterOutageKeywords": True,
        },
        {
            "id": "tr_media_rss",
            "name": "TRT Haber & AA (İstanbul Kesinti Filtreli RSS)",
            "kategori": "Otomatik",
            "urls": [
                "https://www.trthaber.com/gundem_articles.rss",
                "https://www.aa.com.tr/tr/rss/default?cat=guncel",
            ],
            "type": "rss",
            "filterOutageKeywords": True,
        },
        {
            "id": "iski_live",
            "name": "İSKİ Resmi Arıza-Kesinti Sayfası",
            "kategori": "Su",
            "urls": [
                "https://iski.istanbul/ariza-kesinti/",
                "https://iski.istanbul/abone-hizmetleri/ariza-kesinti/",
            ],
            "type": "iski_html",
            "filterOutageKeywords": False,
        },
        {
            "id": "ibb_ckan",
            "name": "İBB Açık Veri Portalı (CKAN API)",
            "kategori": "Açık Veri",
            "urls": [
                "https://data.ibb.gov.tr/api/3/action/package_search?q=kesinti&rows=10",
                "https://data.ibb.gov.tr/api/3/action/package_search?q=su&rows=8",
            ],
            "type": "ibb_ckan",
            "filterOutageKeywords": False,
        },
    ]


def load_custom_sources():
    if not os.path.isfile(CUSTOM_SOURCES_FILE):
        return []
    try:
        with open(CUSTOM_SOURCES_FILE, "r", encoding="utf-8") as f:
            data = json.load(f)
            return data if isinstance(data, list) else []
    except Exception:
        return []


def save_custom_sources(sources):
    with open(CUSTOM_SOURCES_FILE, "w", encoding="utf-8") as f:
        json.dump(sources, f, ensure_ascii=False, indent=2)


def extract_domain(url):
    m = re.match(r"^https?://(?:www\.)?([^/?#]+)", str(url), flags=re.I)
    return m.group(1) if m else "Özel Kaynak"


MAX_CUSTOM_SOURCES = 15


def is_safe_public_url(raw_url):
    try:
        parsed = urllib.parse.urlparse(raw_url)
        if parsed.scheme not in ("http", "https") or not parsed.hostname:
            return False, "Yalnızca http:// veya https:// adresleri desteklenir."
        host = parsed.hostname.strip().lower()
        if host in ("localhost", "0.0.0.0") or host.endswith(".local") or host.endswith(".internal"):
            return False, "Yerel/dahili ağ adreslerine izin verilmez."
        infos = socket.getaddrinfo(host, parsed.port or (443 if parsed.scheme == "https" else 80))
        for info in infos:
            ip_obj = ipaddress.ip_address(info[4][0])
            if (
                ip_obj.is_private
                or ip_obj.is_loopback
                or ip_obj.is_link_local
                or ip_obj.is_multicast
                or ip_obj.is_reserved
                or ip_obj.is_unspecified
            ):
                return False, "Özel veya yerel IP adreslerine erişim engellendi."
        return True, ""
    except Exception:
        return False, "Alan adı doğrulanamadı."


def fetch_single_source(src, now_str):
    best_status = None
    news_items = []
    outages = []
    ibb_items = []

    for url in src["urls"]:
        try:
            r = requests.get(url, headers=HTTP_HEADERS, timeout=12, allow_redirects=True)
            code = r.status_code
            r.encoding = r.apparent_encoding or "utf-8"
            body = r.text or ""

            if code != 200:
                note = (
                    f"Kurum WAF/kota engeli (HTTP {code})"
                    if code in (403, 429, 503)
                    else f"Erişim hatası (HTTP {code})"
                )
                best_status = {
                    "id": src["id"],
                    "name": src["name"],
                    "kategori": src["kategori"],
                    "httpCode": code,
                    "status": "ENGEL",
                    "count": 0,
                    "note": note,
                    "checkedAt": now_str,
                }
                continue

            stype = src["type"]
            if stype == "rss":
                items, note = parse_feed_xml(body, src["kategori"], src["filterOutageKeywords"], now_str)
                for it in items:
                    it["source_id"] = src["id"]
                news_items.extend(items)
                best_status = {
                    "id": src["id"],
                    "name": src["name"],
                    "kategori": src["kategori"],
                    "httpCode": 200,
                    "status": "OK",
                    "count": len(items),
                    "note": note,
                    "checkedAt": now_str,
                }
                if items:
                    break
            elif stype == "iski_html":
                st, items, note = parse_iski_html(body, url, now_str)
                for it in items:
                    it["source_id"] = src["id"]
                outages.extend(items)
                best_status = {
                    "id": src["id"],
                    "name": src["name"],
                    "kategori": src["kategori"],
                    "httpCode": 200,
                    "status": st,
                    "count": len(items),
                    "note": note,
                    "checkedAt": now_str,
                }
                if items or st == "OK":
                    break
            elif stype == "ibb_ckan":
                pkgs = parse_ibb_ckan(body)
                ibb_items.extend(pkgs)
                best_status = {
                    "id": src["id"],
                    "name": src["name"],
                    "kategori": src["kategori"],
                    "httpCode": 200,
                    "status": "OK",
                    "count": len(pkgs),
                    "note": "CKAN API güncel" if pkgs else "Paket listesi boş döndü",
                    "checkedAt": now_str,
                }
                if pkgs:
                    break
            elif stype == "universal_custom":
                c_news, c_out, note = parse_universal_custom(body, url, src["name"], src["kategori"], now_str)
                for it in c_news:
                    it["source_id"] = src["id"]
                for it in c_out:
                    it["source_id"] = src["id"]
                news_items.extend(c_news)
                outages.extend(c_out)
                best_status = {
                    "id": src["id"],
                    "name": src["name"],
                    "kategori": src["kategori"],
                    "httpCode": 200,
                    "status": "OK",
                    "count": len(c_news) + len(c_out),
                    "note": note,
                    "checkedAt": now_str,
                }
                break
        except Exception as exc:
            best_status = {
                "id": src["id"],
                "name": src["name"],
                "kategori": src["kategori"],
                "httpCode": 0,
                "status": "HATA",
                "count": 0,
                "note": str(exc)[:130],
                "checkedAt": now_str,
            }

    return best_status, news_items, outages, ibb_items


def refresh_live_feeds(force=False):
    with LIVE_LOCK:
        elapsed = (time.time() * 1000 - LIVE_STATE.get("lastRunMs", 0)) / 1000.0
        if not force and LIVE_STATE.get("lastRunMs", 0) > 0 and elapsed < LIVE_GUARD_SEC:
            out = dict(LIVE_STATE)
            out["refreshedNow"] = False
            out["cooldownNote"] = f"Son çekim {int(elapsed)} sn önce yapıldı; güncel önbellek gösteriliyor."
            return out

    now_dt = now_ist()
    now_str = fmt_dt(now_dt)
    custom_list = load_custom_sources()
    sources = get_default_sources()
    for c in custom_list:
        sources.append({
            "id": "custom_" + c["id"],
            "name": "[Özel] " + c["name"],
            "kategori": c.get("kategori", "Otomatik"),
            "urls": [c["url"]],
            "type": "universal_custom",
            "filterOutageKeywords": False,
        })

    source_statuses = []
    fresh_news = []
    fresh_outages = []
    ibb_datasets = []

    with concurrent.futures.ThreadPoolExecutor(max_workers=8) as ex:
        futs = [ex.submit(fetch_single_source, s, now_str) for s in sources]
        for fut in futs:
            st, n_list, o_list, ckan_list = fut.result()
            if st:
                source_statuses.append(st)
            fresh_news.extend(n_list)
            fresh_outages.extend(o_list)
            ibb_datasets.extend(ckan_list)

    with LIVE_LOCK:
        # Purge any previously cached irrelevant items and merge fresh news deduplicated by haber_id
        news_map = {}
        for n in LIVE_STATE.get("news", []):
            is_custom = str(n.get("source_id") or "").startswith("custom_")
            if is_custom or is_istanbul_outage_relevant(n.get("baslik", ""), n.get("ilceler", "")):
                news_map[n["haber_id"]] = n
        for n in fresh_news:
            news_map[n["haber_id"]] = n
        merged_news = sorted(
            news_map.values(),
            key=lambda x: str(x.get("yayin_tarihi", "")),
            reverse=True,
        )[:150]

        # Merge outages deduplicated by kayit_id
        out_map = {o["kayit_id"]: o for o in LIVE_STATE.get("activeOutages", [])}
        fresh_ids = set()
        for o in fresh_outages:
            fresh_ids.add(o["kayit_id"])
            if o["kayit_id"] in out_map:
                o["ilk_gorulme"] = out_map[o["kayit_id"]].get("ilk_gorulme", now_str)
            out_map[o["kayit_id"]] = o
        iski_ok = any(s["id"] == "iski_live" and s["status"] == "OK" for s in source_statuses)
        if iski_ok:
            for oid, rec in out_map.items():
                if oid not in fresh_ids and rec.get("durum") == "Aktif":
                    rec["durum"] = "Giderildi"
        merged_outages = sorted(
            out_map.values(),
            key=lambda x: (0 if x.get("durum") == "Aktif" else 1, str(x.get("son_gorulme", ""))),
            reverse=False,
        )[:150]

        new_logs = [
            {
                "zaman": now_str,
                "kaynak": s["name"],
                "http_kod": s["httpCode"],
                "durum": s["status"],
                "kayit_sayisi": s["count"],
                "not": s["note"],
            }
            for s in source_statuses
        ]
        merged_logs = (new_logs + LIVE_STATE.get("logs", []))[:40]

        next_dt = now_dt + datetime.timedelta(minutes=LIVE_INTERVAL_MIN)
        LIVE_STATE.update({
            "ok": True,
            "intervalMin": LIVE_INTERVAL_MIN,
            "triggerActive": True,
            "lastRunMs": int(time.time() * 1000),
            "lastRunAt": now_str,
            "nextRunAt": next_dt.strftime("%H:%M"),
            "sourceStatuses": source_statuses,
            "ibbDatasets": ibb_datasets if ibb_datasets else LIVE_STATE.get("ibbDatasets", []),
            "customSources": custom_list,
            "activeOutages": merged_outages,
            "news": merged_news,
            "logs": merged_logs,
            "refreshedNow": True,
            "cooldownNote": f"Tüm kaynaklar güncellendi ({len(merged_news)} haber, {len(ibb_datasets)} İBB paketi).",
        })

        try:
            with open(LIVE_STATE_FILE, "w", encoding="utf-8") as f:
                json.dump(LIVE_STATE, f, ensure_ascii=False)
        except Exception:
            pass
        return dict(LIVE_STATE)


def load_cached_live_state():
    if os.path.isfile(LIVE_STATE_FILE):
        try:
            with open(LIVE_STATE_FILE, "r", encoding="utf-8") as f:
                saved = json.load(f)
            if isinstance(saved, dict):
                cleaned_news = []
                for n in saved.get("news", []):
                    is_custom = str(n.get("source_id") or "").startswith("custom_")
                    if is_custom or is_istanbul_outage_relevant(n.get("baslik", ""), n.get("ilceler", "")):
                        cleaned_news.append(n)
                saved["news"] = cleaned_news
                with LIVE_LOCK:
                    LIVE_STATE.update(saved)
                    LIVE_STATE["customSources"] = load_custom_sources()
        except Exception:
            pass


def background_live_loop():
    while True:
        try:
            refresh_live_feeds(force=True)
        except Exception as e:
            print(f"[LiveScheduler] Hata: {e}")
        time.sleep(LIVE_INTERVAL_SEC)


# ===================== OSM MAHALLE SINIRLARI + YEREL ÖNBELLEK =====================

def stitch_ways_mahalle(ways):
    segs = [list(w) for w in ways if len(w) >= 2]
    rings = []

    def eq(a, b):
        return abs(a[0] - b[0]) < 1e-5 and abs(a[1] - b[1]) < 1e-5

    while segs:
        ring = segs.pop(0)
        changed = True
        while changed and not eq(ring[0], ring[-1]):
            changed = False
            for i, s in enumerate(segs):
                if eq(ring[-1], s[0]):
                    ring.extend(s[1:])
                    segs.pop(i)
                    changed = True
                    break
                elif eq(ring[-1], s[-1]):
                    ring.extend(list(reversed(s))[1:])
                    segs.pop(i)
                    changed = True
                    break
                elif eq(ring[0], s[-1]):
                    ring = s[:-1] + ring
                    segs.pop(i)
                    changed = True
                    break
                elif eq(ring[0], s[0]):
                    ring = list(reversed(s))[:-1] + ring
                    segs.pop(i)
                    changed = True
                    break
        if len(ring) >= 4:
            if not eq(ring[0], ring[-1]):
                ring.append(ring[0])
            simp = [[round(ring[0][0], 5), round(ring[0][1], 5)]]
            for pt in ring[1:-1]:
                prev = simp[-1]
                if abs(pt[0] - prev[0]) + abs(pt[1] - prev[1]) > 0.00025:
                    simp.append([round(pt[0], 5), round(pt[1], 5)])
            simp.append(simp[0])
            if len(simp) >= 4:
                rings.append(simp)
    return rings


def osm_to_mahalle_geojson(osm_json):
    feats = []
    seen = set()
    for el in osm_json.get("elements", []):
        if el.get("type") != "relation":
            continue
        tags = el.get("tags") or {}
        raw_name = tags.get("name") or tags.get("name:tr") or ""
        if not raw_name:
            continue
        nk = norm_tr(raw_name)
        if not nk or nk in seen:
            continue
        outer_ways = []
        for m in el.get("members", []):
            if m.get("type") == "way" and m.get("geometry") and m.get("role") in ("outer", ""):
                outer_ways.append([[pt["lon"], pt["lat"]] for pt in m["geometry"]])
        rings = stitch_ways_mahalle(outer_ways)
        if not rings:
            continue
        seen.add(nk)
        geom = (
            {"type": "Polygon", "coordinates": [rings[0]]}
            if len(rings) == 1
            else {"type": "MultiPolygon", "coordinates": [[r] for r in rings]}
        )
        feats.append({"type": "Feature", "properties": {"name": raw_name}, "geometry": geom})
    return {"type": "FeatureCollection", "features": feats}


def get_district_neighborhoods(district_name, bbox_str=""):
    d_norm = norm_tr(district_name)
    if not d_norm:
        return None
    cache_path = os.path.join(MAHALLE_CACHE_DIR, f"{d_norm}.geojson")
    if os.path.isfile(cache_path):
        try:
            with open(cache_path, "r", encoding="utf-8") as f:
                data = json.load(f)
            if data and data.get("features"):
                return data
        except Exception:
            pass

    alt_name = "(Eyüpsultan|Eyüp)" if d_norm == "EYUPSULTAN" else district_name
    q1 = (
        '[out:json][timeout:18];'
        'area["name"="İstanbul"]["admin_level"="4"]->.ist;'
        f'rel(area.ist)["boundary"="administrative"]["admin_level"="6"]["name"~"^{alt_name}$",i];'
        'map_to_area->.d;'
        'rel(area.d)["boundary"="administrative"]["admin_level"="8"];out geom;'
    )
    queries = [q1]
    if bbox_str and re.match(r"^[\d.,\-]+$", bbox_str):
        queries.append(
            f'[out:json][timeout:18];rel["boundary"="administrative"]["admin_level"="8"]({bbox_str});out geom;'
        )

    for mirror in OVERPASS_MIRRORS:
        for q in queries:
            try:
                r = requests.post(mirror, data={"data": q}, headers=HTTP_HEADERS, timeout=20)
                if r.status_code == 200:
                    gj = osm_to_mahalle_geojson(r.json())
                    if gj["features"]:
                        with open(cache_path, "w", encoding="utf-8") as f:
                            json.dump(gj, f, ensure_ascii=False, separators=(",", ":"))
                        return gj
            except Exception:
                continue
    return None


# ===================== HTTP REQUEST HANDLER =====================

class PortalHandler(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def log_message(self, fmt, *args):
        if os.environ.get("QUIET_LOGS") == "1":
            return
        print(f"[{fmt_dt()}] {self.address_string()} - {fmt % args}")

    def send_json(self, obj, status=200):
        body = json.dumps(obj, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)

    def read_json_body(self):
        length = int(self.headers.get("Content-Length", "0") or "0")
        if length <= 0 or length > 200_000:
            return {}
        raw = self.rfile.read(length)
        try:
            return json.loads(raw.decode("utf-8"))
        except Exception:
            return {}

    def do_HEAD(self):
        parsed = urllib.parse.urlparse(self.path)
        if parsed.path in ("/", "", "/api/health"):
            self.send_response(200)
            self.send_header("Content-Type", "text/html; charset=utf-8")
            self.end_headers()
        else:
            self.do_GET()

    def do_GET(self):
        parsed = urllib.parse.urlparse(self.path)
        path = parsed.path
        qs = urllib.parse.parse_qs(parsed.query)

        if path == "/api/health":
            self.send_json({"ok": True, "time": fmt_dt(), "port": PORT})
            return

        if path == "/api/live":
            with LIVE_LOCK:
                has_run = LIVE_STATE.get("lastRunMs", 0) > 0
                snapshot = dict(LIVE_STATE)
            if not has_run:
                snapshot = refresh_live_feeds(force=True)
            self.send_json(snapshot)
            return

        if path == "/api/neighborhoods":
            dist = (qs.get("district") or [""])[0].strip()
            bbox = (qs.get("bbox") or [""])[0].strip()
            if not dist:
                self.send_json({"ok": False, "error": "district parametresi gerekli"}, status=400)
                return
            gj = get_district_neighborhoods(dist, bbox)
            if gj and gj.get("features"):
                self.send_json({"ok": True, "district": dist, "geojson": gj})
            else:
                self.send_json({"ok": False, "district": dist, "error": "OSM mahalle sınırları şu an alınamadı"}, status=200)
            return

        # Serve static files from public/
        rel = "index.html" if path in ("/", "") else path.lstrip("/")
        safe_path = os.path.normpath(os.path.join(PUBLIC_DIR, rel))
        if not safe_path.startswith(PUBLIC_DIR) or not os.path.isfile(safe_path):
            self.send_response(404)
            self.send_header("Content-Type", "text/plain; charset=utf-8")
            self.send_header("Content-Length", "9")
            self.end_headers()
            self.wfile.write(b"Not Found")
            return

        mime, _ = mimetypes.guess_type(safe_path)
        if safe_path.endswith(".geojson") or safe_path.endswith(".json"):
            mime = "application/json; charset=utf-8"
        elif safe_path.endswith(".js"):
            mime = "application/javascript; charset=utf-8"
        elif safe_path.endswith(".css"):
            mime = "text/css; charset=utf-8"
        elif safe_path.endswith(".html"):
            mime = "text/html; charset=utf-8"
        elif not mime:
            mime = "application/octet-stream"

        with open(safe_path, "rb") as f:
            data = f.read()

        self.send_response(200)
        self.send_header("Content-Type", mime)
        self.send_header("Content-Length", str(len(data)))
        if safe_path.endswith(".geojson") or "/data/" in path:
            self.send_header("Cache-Control", "public, max-age=300")
        else:
            self.send_header("Cache-Control", "no-cache")
        self.end_headers()
        self.wfile.write(data)

    def do_POST(self):
        parsed = urllib.parse.urlparse(self.path)
        path = parsed.path

        if path == "/api/live/refresh":
            body = self.read_json_body()
            force = bool(body.get("force", True))
            res = refresh_live_feeds(force=force)
            self.send_json(res)
            return

        if path == "/api/custom-sources":
            body = self.read_json_body()
            raw_url = str(body.get("url") or "").strip()
            if not re.match(r"^https?://[^\s]+$", raw_url, flags=re.I):
                self.send_json({"ok": False, "error": "Lütfen http:// veya https:// ile başlayan geçerli bir URL girin."}, status=400)
                return
            ok_url, reason = is_safe_public_url(raw_url)
            if not ok_url:
                self.send_json({"ok": False, "error": reason}, status=400)
                return
            label = str(body.get("label") or "").strip() or extract_domain(raw_url)
            cat = body.get("category") if body.get("category") in ("Elektrik", "Su") else "Otomatik"
            cid = short_hash("CUSTOM|" + raw_url)
            now_str = fmt_dt()

            customs = load_custom_sources()
            updated = False
            for c in customs:
                if c.get("url") == raw_url:
                    c.update({"id": cid, "name": label, "kategori": cat, "addedAt": now_str})
                    updated = True
                    break
            if not updated:
                if len(customs) >= MAX_CUSTOM_SOURCES:
                    self.send_json({"ok": False, "error": f"En fazla {MAX_CUSTOM_SOURCES} özel kaynak eklenebilir."}, status=400)
                    return
                customs.append({"id": cid, "name": label, "kategori": cat, "url": raw_url, "addedAt": now_str})
            save_custom_sources(customs)

            # Immediately fetch ONLY the newly added custom source (fast, ~1-2s) and merge into LIVE_STATE
            src_spec = {
                "id": "custom_" + cid,
                "name": "[Özel] " + label,
                "kategori": cat,
                "urls": [raw_url],
                "type": "universal_custom",
                "filterOutageKeywords": False,
            }
            st, c_news, c_out, _ = fetch_single_source(src_spec, now_str)
            with LIVE_LOCK:
                LIVE_STATE["customSources"] = customs
                statuses = [s for s in LIVE_STATE.get("sourceStatuses", []) if s.get("id") != src_spec["id"]]
                if st:
                    statuses.append(st)
                    LIVE_STATE["logs"] = ([{
                        "zaman": now_str, "kaynak": st["name"], "http_kod": st["httpCode"],
                        "durum": st["status"], "kayit_sayisi": st["count"], "not": st["note"],
                    }] + LIVE_STATE.get("logs", []))[:40]
                LIVE_STATE["sourceStatuses"] = statuses

                news_map = {n["haber_id"]: n for n in LIVE_STATE.get("news", [])}
                for n in c_news:
                    news_map[n["haber_id"]] = n
                LIVE_STATE["news"] = sorted(news_map.values(), key=lambda x: str(x.get("yayin_tarihi", "")), reverse=True)[:150]

                out_map = {o["kayit_id"]: o for o in LIVE_STATE.get("activeOutages", [])}
                for o in c_out:
                    out_map[o["kayit_id"]] = o
                LIVE_STATE["activeOutages"] = list(out_map.values())[:150]
                LIVE_STATE["cooldownNote"] = f"Özel kaynak eklendi ve tarandı: {label} ({st['count'] if st else 0} kayıt)"
                try:
                    with open(LIVE_STATE_FILE, "w", encoding="utf-8") as f:
                        json.dump(LIVE_STATE, f, ensure_ascii=False)
                except Exception:
                    pass
                res = dict(LIVE_STATE)
            self.send_json(res)
            return

        self.send_json({"ok": False, "error": "Endpoint bulunamadı"}, status=404)

    def do_DELETE(self):
        parsed = urllib.parse.urlparse(self.path)
        qs = urllib.parse.parse_qs(parsed.query)
        if parsed.path == "/api/custom-sources":
            cid = (qs.get("id") or [""])[0].strip()
            src_id = "custom_" + cid
            customs = [c for c in load_custom_sources() if c.get("id") != cid]
            save_custom_sources(customs)
            with LIVE_LOCK:
                LIVE_STATE["customSources"] = customs
                LIVE_STATE["sourceStatuses"] = [s for s in LIVE_STATE.get("sourceStatuses", []) if s.get("id") != src_id]
                LIVE_STATE["news"] = [n for n in LIVE_STATE.get("news", []) if n.get("source_id") != src_id]
                LIVE_STATE["activeOutages"] = [o for o in LIVE_STATE.get("activeOutages", []) if o.get("source_id") != src_id]
                LIVE_STATE["cooldownNote"] = "Özel kaynak kaldırıldı."
                try:
                    with open(LIVE_STATE_FILE, "w", encoding="utf-8") as f:
                        json.dump(LIVE_STATE, f, ensure_ascii=False)
                except Exception:
                    pass
                snapshot = dict(LIVE_STATE)
            self.send_json(snapshot)
            return
        self.send_json({"ok": False, "error": "Endpoint bulunamadı"}, status=404)


class QuietThreadingHTTPServer(ThreadingHTTPServer):
    def handle_error(self, request, client_address):
        import sys
        exc = sys.exc_info()[1]
        if isinstance(exc, (ConnectionResetError, ConnectionAbortedError, BrokenPipeError, TimeoutError)):
            return
        super().handle_error(request, client_address)


def main():
    load_cached_live_state()
    t = threading.Thread(target=background_live_loop, daemon=True)
    t.start()
    httpd = QuietThreadingHTTPServer(("0.0.0.0", PORT), PortalHandler)
    print(f"Istanbul Altyapi & SES-2023 Analiz Portali hazir: http://127.0.0.1:{PORT}/ (0.0.0.0:{PORT})")
    try:
        httpd.serve_forever()
    except KeyboardInterrupt:
        print("\nSunucu kapatılıyor...")
        httpd.server_close()


if __name__ == "__main__":
    main()
