import json
import os
import re
import requests

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ILCE_GEO = os.path.join(ROOT, "public", "istanbul_39_ilce.geojson")
SU_MAHALLE = os.path.join(ROOT, "public", "data", "su_mahalle.json")
OUT_DIR = os.path.join(ROOT, "cache", "mahalle")
os.makedirs(OUT_DIR, exist_ok=True)

URLS = [
    "https://raw.githubusercontent.com/sahircansurmeli/istanbul-geojson/master/mahalle_geojson.json",
    "https://cdn.jsdelivr.net/gh/sahircansurmeli/istanbul-geojson@master/mahalle_geojson.json",
]

HEADERS = {"User-Agent": "Mozilla/5.0 IstanbulAltyapiPortal/1.0"}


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
    return s


def norm_mah(name):
    if not name:
        return ""
    s = str(name).strip()
    rep = {
        "İ": "I", "ı": "I", "Ğ": "G", "ğ": "G", "Ü": "U", "ü": "U",
        "Ş": "S", "ş": "S", "Ö": "O", "ö": "O", "Ç": "C", "ç": "C",
    }
    for k, v in rep.items():
        s = s.replace(k, v)
    s = s.upper()
    s = re.sub(r"\b(MAHALLESI|MAHALLE|MAH|MH|KOYU|KOY)\b\.?", " ", s)
    s = re.sub(r"\b100\.?\s*YIL\b", "YUZUNCUYIL", s)
    s = re.sub(r"\b75\.?\s*YIL\b", "YETMISBESINCIYIL", s)
    s = re.sub(r"\b50\.?\s*YIL\b", "ELLINCIYIL", s)
    s = re.sub(r"\b19\s*MAYIS\b", "ONDOKUZMAYIS", s)
    s = re.sub(r"\b15\s*TEMMUZ\b", "ONBESTEMMUZ", s)
    s = re.sub(r"\bM\.?\s*AKIF\b", "MEHMETAKIF", s)
    s = re.sub(r"\bM\.?\s*KEMAL\b", "MUSTAFAKEMAL", s)
    s = re.sub(r"\bK\.?\s*KARABEKIR\b", "KAZIMKARABEKIR", s)
    s = re.sub(r"\bF\.?\s*S\.?\s*M\.?\b", "FATIHSULTANMEHMET", s)
    s = re.sub(r"\bG\.?\s*O\.?\s*P\.?\b", "GAZIOSMANPASA", s)
    return re.sub(r"[^A-Z0-9]", "", s)


def round_coords(obj, prec=5):
    if isinstance(obj, list):
        if obj and isinstance(obj[0], (int, float)):
            return [round(float(obj[0]), prec), round(float(obj[1]), prec)]
        return [round_coords(x, prec) for x in obj]
    return obj


def ring_centroid(ring):
    if not ring:
        return None
    xs = [p[0] for p in ring]
    ys = [p[1] for p in ring]
    return sum(xs) / len(xs), sum(ys) / len(ys)


def geom_point(geom):
    if not geom:
        return None
    t = geom.get("type")
    c = geom.get("coordinates")
    if t == "Polygon" and c:
        return ring_centroid(c[0])
    if t == "MultiPolygon" and c:
        best = max((p[0] for p in c if p and p[0]), key=len, default=None)
        return ring_centroid(best) if best else None
    return None


def point_in_ring(x, y, ring):
    inside = False
    n = len(ring)
    j = n - 1
    for i in range(n):
        xi, yi = ring[i][0], ring[i][1]
        xj, yj = ring[j][0], ring[j][1]
        if ((yi > y) != (yj > y)) and (x < (xj - xi) * (y - yi) / (yj - yi + 1e-15) + xi):
            inside = not inside
        j = i
    return inside


def point_in_geom(x, y, geom):
    t = geom.get("type")
    c = geom.get("coordinates")
    if t == "Polygon" and c:
        return point_in_ring(x, y, c[0])
    if t == "MultiPolygon" and c:
        return any(point_in_ring(x, y, poly[0]) for poly in c if poly and poly[0])
    return False


def main():
    gj = None
    for url in URLS:
        print(f"İndiriliyor: {url}")
        try:
            r = requests.get(url, headers=HEADERS, timeout=30)
            if r.status_code == 200:
                raw_txt = r.text
                # Repair missing commas between Feature objects if present
                repaired = re.sub(r'\}\s*\{\s*"type"\s*:\s*"Feature"', '},\n{"type":"Feature"', raw_txt)
                repaired = re.sub(r',\s*([\]\}])', r'\1', repaired)
                gj = json.loads(repaired)
                print(f"  -> HTTP 200 ({len(r.content)/1024:.1f} KB), {len(gj.get('features', []))} mahalle poligonu")
                break
        except Exception as e:
            print(f"  -> Hata: {e}")

    if not gj or not gj.get("features"):
        raise RuntimeError("Mahalle GeoJSON indirilemedi!")

    sample_props = gj["features"][0].get("properties", {})
    print("Örnek özellik anahtarları:", sample_props)

    with open(ILCE_GEO, "r", encoding="utf-8") as f:
        ilce_gj = json.load(f)
    district_norms = {f["properties"]["norm"]: f["properties"]["name"] for f in ilce_gj["features"]}
    district_geoms = [(f["properties"]["norm"], f["geometry"]) for f in ilce_gj["features"]]

    by_dist = {dn: [] for dn in district_norms}

    for feat in gj["features"]:
        props = feat.get("properties") or {}
        geom = feat.get("geometry")
        if not geom:
            continue

        # Detect district name and neighborhood name from Nominatim/OSM properties
        disp = str(props.get("display_name") or "").strip()
        disp_parts = [p.strip() for p in disp.split(",") if p.strip()]
        addr = props.get("address") if isinstance(props.get("address"), dict) else {}

        dn = ""
        # 1) Check display_name parts for an exact Istanbul district match
        for part in disp_parts[1:]:
            cand = norm_tr(part)
            if cand in district_norms:
                dn = cand
                break

        # 2) Check address sub-dict values
        if dn not in district_norms:
            for k in ("town", "county", "district", "city_district", "suburb", "archipelago", "municipality", "city"):
                cand = norm_tr(addr.get(k, ""))
                if cand in district_norms:
                    dn = cand
                    break

        # 3) Check direct flat property keys
        if dn not in district_norms:
            for k in ("ILCE_ADI", "ilce_adi", "ilce", "ILCE", "COUNTY_NAME", "county_name", "district", "DISTRICT"):
                cand = norm_tr(props.get(k, ""))
                if cand in district_norms:
                    dn = cand
                    break

        # 4) Fallback: point-in-polygon against verified 39 districts
        if dn not in district_norms:
            pt = geom_point(geom)
            if pt:
                for cand_dn, cand_geom in district_geoms:
                    if point_in_geom(pt[0], pt[1], cand_geom):
                        dn = cand_dn
                        break

        if dn not in district_norms:
            continue

        m_raw = disp_parts[0] if disp_parts else ""
        if not m_raw:
            for k in ("MAHALLE_ADI", "mahalle_adi", "MAHALLE", "mahalle", "NEIGHBORHOOD_NAME", "name", "NAME", "ADI", "adi"):
                if props.get(k):
                    m_raw = str(props[k]).strip()
                    break
        if not m_raw:
            continue

        by_dist[dn].append({
            "type": "Feature",
            "properties": {"name": m_raw, "district": district_norms[dn]},
            "geometry": {
                "type": geom["type"],
                "coordinates": round_coords(geom["coordinates"], 5),
            },
        })

    total_written = 0
    covered_districts = 0
    for dn, feats in by_dist.items():
        if feats:
            covered_districts += 1
            total_written += len(feats)
            out_path = os.path.join(OUT_DIR, f"{dn}.geojson")
            with open(out_path, "w", encoding="utf-8") as f:
                json.dump({"type": "FeatureCollection", "features": feats}, f, ensure_ascii=False, separators=(",", ":"))

    # Check matching rate against 967 Su_Mahalle rows
    with open(SU_MAHALLE, "r", encoding="utf-8") as f:
        su_mah = json.load(f)["rows"]

    matched_su = 0
    for r in su_mah:
        dn = norm_tr(r[0])
        mk = norm_mah(r[1])
        dist_feats = by_dist.get(dn, [])
        feat_keys = {norm_mah(ft["properties"]["name"]) for ft in dist_feats}
        if (
            mk in feat_keys
            or (mk == "MERKEZ" and (dn + "MERKEZ") in feat_keys)
            or (mk == dn + "MERKEZ" and "MERKEZ" in feat_keys)
            or any(len(mk) >= 4 and len(fk) >= 4 and (fk.startswith(mk) or mk.startswith(fk)) for fk in feat_keys)
        ):
            matched_su += 1

    print(f"\nBAŞARILI! {covered_districts}/39 ilçe için toplam {total_written} gerçek mahalle poligonu yerel önbelleğe kaydedildi.")
    print(f"İSKİ Su_Mahalle eşleşme doğrulaması: {matched_su} / {len(su_mah)} mahalle ({100.0*matched_su/len(su_mah):.1f}%)")


if __name__ == "__main__":
    main()
