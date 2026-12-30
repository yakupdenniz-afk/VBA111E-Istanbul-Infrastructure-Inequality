import json
import os
import re
import sys
import requests

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ILCE_JSON = os.path.join(ROOT, "public", "data", "ilce_ozet.json")
OUT_GEOJSON = os.path.join(ROOT, "public", "istanbul_39_ilce.geojson")

CDN_URLS = [
    "https://raw.githubusercontent.com/ozanyerli/istanbul-districts-geojson/main/istanbul-districts.json",
    "https://cdn.jsdelivr.net/gh/ozanyerli/istanbul-districts-geojson@main/istanbul-districts.json",
    "https://raw.githubusercontent.com/sahircansurmeli/istanbul-geojson/master/ilce_geojson.json",
    "https://cdn.jsdelivr.net/gh/sahircansurmeli/istanbul-geojson@master/ilce_geojson.json",
]

OVERPASS_MIRRORS = [
    "https://overpass-api.de/api/interpreter",
    "https://overpass.kumi.systems/api/interpreter",
    "https://maps.mail.ru/osm/tools/overpass/api/interpreter",
]

HEADERS = {
    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) IstanbulAltyapiPortal/1.0"
}


def norm_tr(name):
    if not name:
        return ""
    s = str(name).strip()
    rep = {
        "İ": "I", "ı": "i", "Ğ": "G", "ğ": "g", "Ü": "U", "ü": "u",
        "Ş": "S", "ş": "s", "Ö": "O", "ö": "o", "Ç": "C", "ç": "c",
    }
    for k, v in rep.items():
        s = s.replace(k, v)
    s = re.sub(r"[^A-Z]", "", s.upper())
    if s == "EYUP":
        s = "EYUPSULTAN"
    if s == "BCEKMECE":
        s = "BUYUKCEKMECE"
    if s == "KCEKMECE":
        s = "KUCUKCEKMECE"
    if s == "GOPASA":
        s = "GAZIOSMANPASA"
    return s


def first_coord(geom):
    if not geom or "coordinates" not in geom:
        return None
    c = geom["coordinates"]
    while isinstance(c, list) and c and isinstance(c[0], list):
        c = c[0]
    return c if isinstance(c, list) and len(c) >= 2 else None


def round_coords(obj, prec=5):
    if isinstance(obj, list):
        if obj and isinstance(obj[0], (int, float)):
            return [round(float(obj[0]), prec), round(float(obj[1]), prec)]
        return [round_coords(x, prec) for x in obj]
    return obj


def count_vertices(geom):
    def walk(c):
        if not isinstance(c, list) or not c:
            return 0
        if isinstance(c[0], (int, float)):
            return 1
        return sum(walk(x) for x in c)
    return walk(geom.get("coordinates", []))


def get_prop_name(props):
    if not isinstance(props, dict):
        return ""
    for k in ("shapeName", "name", "NAME", "ILCE_ADI", "ilce_adi", "ILCE", "ilce", "DISTRICT", "district", "adi", "ADI", "NAME_2"):
        if props.get(k):
            return str(props[k])
    return ""


def filter_and_standardize(gj, expected_map):
    feats = []
    seen = set()
    for f in gj.get("features", []):
        raw = get_prop_name(f.get("properties"))
        nk = norm_tr(raw)
        if nk not in expected_map or nk in seen:
            continue
        geom = f.get("geometry")
        pt = first_coord(geom)
        if not pt:
            continue
        lon, lat = float(pt[0]), float(pt[1])
        if not (27.85 <= lon <= 30.05 and 40.70 <= lat <= 41.70):
            continue
        seen.add(nk)
        feats.append({
            "type": "Feature",
            "properties": {
                "name": expected_map[nk],
                "norm": nk,
            },
            "geometry": {
                "type": geom["type"],
                "coordinates": round_coords(geom["coordinates"], 5),
            },
        })
    return feats


def stitch_ways(ways):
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
                if abs(pt[0] - prev[0]) + abs(pt[1] - prev[1]) > 0.0004:
                    simp.append([round(pt[0], 5), round(pt[1], 5)])
            simp.append(simp[0])
            if len(simp) >= 4:
                rings.append(simp)
    return rings


def overpass_to_features(osm_json, expected_map):
    feats = []
    seen = set()
    for el in osm_json.get("elements", []):
        if el.get("type") != "relation":
            continue
        tags = el.get("tags") or {}
        raw = tags.get("name") or tags.get("name:tr") or ""
        nk = norm_tr(raw)
        if nk not in expected_map or nk in seen:
            continue
        outer_ways = []
        for m in el.get("members", []):
            if m.get("type") == "way" and m.get("geometry") and m.get("role") in ("outer", ""):
                outer_ways.append([[pt["lon"], pt["lat"]] for pt in m["geometry"]])
        rings = stitch_ways(outer_ways)
        if not rings:
            continue
        seen.add(nk)
        geom = (
            {"type": "Polygon", "coordinates": [rings[0]]}
            if len(rings) == 1
            else {"type": "MultiPolygon", "coordinates": [[r] for r in rings]}
        )
        feats.append({
            "type": "Feature",
            "properties": {"name": expected_map[nk], "norm": nk},
            "geometry": geom,
        })
    return feats


def main():
    with open(ILCE_JSON, "r", encoding="utf-8") as f:
        districts = json.load(f)
    expected_map = {norm_tr(d["district"]): d["district"] for d in districts}
    print(f"Beklenen ilçe sayısı: {len(expected_map)}")

    best_feats = []
    best_source = None

    for url in CDN_URLS:
        print(f"Deneniyor: {url}")
        try:
            r = requests.get(url, headers=HEADERS, timeout=20)
            if r.status_code == 200:
                gj = r.json()
                feats = filter_and_standardize(gj, expected_map)
                total_verts = sum(count_vertices(f["geometry"]) for f in feats)
                print(f"  -> {len(feats)}/39 ilçe eşleşti, toplam {total_verts} köşe noktası.")
                if len(feats) > len(best_feats):
                    best_feats = feats
                    best_source = url
                if len(feats) == len(expected_map) and total_verts > 1500:
                    break
        except Exception as e:
            print(f"  -> Hata: {e}")

    if len(best_feats) < len(expected_map):
        print("CDN eksik kaldı, Overpass API deneniyor...")
        q = '[out:json][timeout:30];relation["boundary"="administrative"]["admin_level"="6"](40.78,27.95,41.60,29.96);out geom;'
        for mirror in OVERPASS_MIRRORS:
            print(f"Overpass: {mirror}")
            try:
                r = requests.post(mirror, data={"data": q}, headers=HEADERS, timeout=35)
                if r.status_code == 200:
                    feats = overpass_to_features(r.json(), expected_map)
                    print(f"  -> Overpass: {len(feats)}/39 ilçe eşleşti.")
                    if len(feats) > len(best_feats):
                        best_feats = feats
                        best_source = mirror
                    if len(feats) == len(expected_map):
                        break
            except Exception as e:
                print(f"  -> Hata: {e}")

    matched_norms = {f["properties"]["norm"] for f in best_feats}
    missing = [v for k, v in expected_map.items() if k not in matched_norms]
    if missing:
        print(f"HATA: Eksik ilçeler var: {missing}")
        sys.exit(1)

    best_feats.sort(key=lambda f: f["properties"]["name"])
    out_gj = {
        "type": "FeatureCollection",
        "source": best_source,
        "features": best_feats,
    }
    os.makedirs(os.path.dirname(OUT_GEOJSON), exist_ok=True)
    with open(OUT_GEOJSON, "w", encoding="utf-8") as f:
        json.dump(out_gj, f, ensure_ascii=False, separators=(",", ":"))

    size_kb = os.path.getsize(OUT_GEOJSON) / 1024.0
    total_verts = sum(count_vertices(f["geometry"]) for f in best_feats)
    print(f"\nBAŞARILI! 39/39 ilçe doğrulandı -> {OUT_GEOJSON} ({size_kb:.1f} KB, {total_verts} köşe)")


if __name__ == "__main__":
    main()
