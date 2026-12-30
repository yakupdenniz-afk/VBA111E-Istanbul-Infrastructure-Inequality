import json
import shutil
import subprocess
import sys
import requests

BASE = "http://127.0.0.1:8050"


def main():
    print("=== 1. STATİK DOSYALAR & BUNDLE TESTİ ===")
    paths = [
        "/", "/styles.css", "/app.js", "/istanbul_39_ilce.geojson",
        "/data/dashboard_bundle.json", "/data/su_konumlar.json", "/data/meta.json",
        "/data/ilce_ozet.json", "/data/elektrik_haftalik.json", "/data/elektrik_saatlik.json",
        "/data/elektrik_neden.json", "/data/su_aylik.json", "/data/su_mahalle.json",
        "/data/korelasyon_matrisi.json", "/data/istatistik_ozet.json",
    ]
    for path in paths:
        r = requests.get(BASE + path, timeout=10)
        assert r.status_code == 200, f"{path} -> HTTP {r.status_code}"
        print(f"  OK {path}: HTTP 200 ({len(r.content)/1024:.1f} KB)")

    print("\n=== 2. 39 İLÇE GEOJSON & SIFIR HALÜSİNASYON DOĞRULAMA ===")
    bundle = requests.get(BASE + "/data/dashboard_bundle.json", timeout=10).json()
    geo = requests.get(BASE + "/istanbul_39_ilce.geojson", timeout=10).json()
    pins = requests.get(BASE + "/data/su_konumlar.json", timeout=10).json()

    d_names = sorted(d["district"] for d in bundle["districts"])
    g_names = sorted(f["properties"]["name"] for f in geo["features"])
    assert len(d_names) == 39, f"Expected 39 districts, got {len(d_names)}"
    assert d_names == g_names, "GeoJSON district names do not match Ilce_Ozet 1:1!"

    ready_pins = [p for p in pins if isinstance(p.get("lat"), (int, float)) and isinstance(p.get("lon"), (int, float))]
    null_pins = [p for p in pins if p.get("lat") is None and p.get("lon") is None]
    assert len(ready_pins) + len(null_pins) == 5989, f"Unexpected pin count: {len(pins)}"

    c = bundle["meta"]["counts"]
    assert c["districts"] == 39
    assert c["elTotal"] == 62822
    assert c["elMomentary0"] == 884
    assert c["elGt0"] == 61938
    assert c["suTotal"] == 11913
    assert c["suMahalleRows"] == 967
    assert c["corrMatrixRows"] == 81
    assert c["statsSummaryRows"] == 23
    print(f"  39/39 ilçe birebir eşleşti | 62.822 elektrik (884 0-dk, 61.938 >0-dk) | 11.913 su | 967 mahalle")
    print(f"  5.989 İSKİ konum: {len(ready_pins)} gerçek lat/lon pin, {len(null_pins)} null (sıfır sahte koordinat)")

    print("\n=== 3. CANLI HABER & İBB CKAN API TESTİ ===")
    live = requests.get(BASE + "/api/live", timeout=30).json()
    assert live.get("ok") is True
    news = live.get("news") or []
    ibb = live.get("ibbDatasets") or []
    outages = live.get("activeOutages") or []
    print(f"  Canlı akış OK: {len(news)} haber | {len(ibb)} İBB CKAN paketi | {len(outages)} aktif tablo kaydı")
    for st in live.get("sourceStatuses") or []:
        print(f"    - {st['name']}: HTTP {st['httpCode']} {st['status']} ({st['count']} kayıt) — {st['note']}")
    assert len(news) > 0, "Canlı haber akışı 0 haber döndürdü!"
    print(f"  Örnek haber: [{news[0]['kategori']} | {news[0]['tip']} | {news[0]['ilceler']}] {news[0]['baslik'][:85]}")

    print("\n=== 4. MAHALLE SINIRLARI API TESTİ (KADIKÖY) ===")
    mah = requests.get(BASE + "/api/neighborhoods", params={"district": "Kadıköy"}, timeout=30).json()
    feats = (mah.get("geojson") or {}).get("features") or []
    print(f"  Kadıköy mahalle API: ok={mah.get('ok')}, poligon sayısı={len(feats)}")

    print("\n=== 5. ÖZEL LİNK EKLEME & SİLME API TESTİ ===")
    test_url = "https://www.trthaber.com/sondakika_articles.rss"
    add_res = requests.post(
        BASE + "/api/custom-sources",
        json={"url": test_url, "label": "Test TRT Son Dakika", "category": "Otomatik"},
        timeout=30,
    ).json()
    assert add_res.get("ok") is True
    customs = add_res.get("customSources") or []
    added = [x for x in customs if x.get("url") == test_url]
    assert len(added) == 1, "Özel kaynak eklenemedi!"
    print(f"  Özel kaynak eklendi ve tarandı: {added[0]['name']} (id={added[0]['id']})")
    del_res = requests.delete(BASE + "/api/custom-sources", params={"id": added[0]["id"]}, timeout=10).json()
    assert del_res.get("ok") is True
    print("  Test özel kaynağı temizlendi.")

    print("\nTÜM API VE VERİ DOĞRULAMA TESTLERİ BAŞARIYLA GEÇTİ!")


if __name__ == "__main__":
    main()
