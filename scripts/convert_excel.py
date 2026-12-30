import datetime
import json
import os
import sys
import openpyxl

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA_DIR = os.path.join(ROOT, "public", "data")
os.makedirs(DATA_DIR, exist_ok=True)

CANDIDATES = [
    "Istanbul_Altyapi_Veritabani_v7.xlsx",
    "Istanbul_Altyapi_Veritabani_Final.xlsx",
]

XLSX_PATH = None
for name in CANDIDATES:
    p = os.path.join(ROOT, name)
    if os.path.isfile(p):
        XLSX_PATH = p
        break

if not XLSX_PATH:
    raise FileNotFoundError(f"Excel dosyası bulunamadı. Arananlar: {CANDIDATES}")

print(f"Kaynak Excel: {os.path.basename(XLSX_PATH)}")


def clean_val(v):
    if v is None:
        return None
    if isinstance(v, (datetime.datetime, datetime.date)):
        return v.strftime("%Y-%m-%d")
    if isinstance(v, bool):
        return v
    if isinstance(v, float):
        if v != v:  # NaN
            return None
        if v.is_integer():
            return int(v)
        return round(v, 6)
    if isinstance(v, int):
        return v
    s = str(v).strip()
    return s if s != "" else None


def read_sheet_objects(wb, sheet_name):
    if sheet_name not in wb.sheetnames:
        return []
    ws = wb[sheet_name]
    rows = list(ws.iter_rows(values_only=True))
    if len(rows) < 2:
        return []
    raw_headers = [clean_val(h) for h in rows[0]]
    # Drop trailing empty header columns
    while raw_headers and raw_headers[-1] is None:
        raw_headers.pop()
    ncols = len(raw_headers)
    out = []
    for r in rows[1:]:
        if not r or clean_val(r[0]) is None:
            continue
        obj = {}
        for i in range(ncols):
            key = raw_headers[i]
            if key is None:
                continue
            val = clean_val(r[i]) if i < len(r) else None
            obj[str(key)] = val
        out.append(obj)
    return out


def read_sheet_compact(wb, sheet_name):
    if sheet_name not in wb.sheetnames:
        return {"cols": [], "rows": []}
    ws = wb[sheet_name]
    rows = list(ws.iter_rows(values_only=True))
    if len(rows) < 2:
        return {"cols": [], "rows": []}
    raw_headers = [clean_val(h) for h in rows[0]]
    while raw_headers and raw_headers[-1] is None:
        raw_headers.pop()
    ncols = len(raw_headers)
    cols = [str(h) for h in raw_headers]
    out_rows = []
    for r in rows[1:]:
        if not r or clean_val(r[0]) is None:
            continue
        out_rows.append([clean_val(r[i]) if i < len(r) else None for i in range(ncols)])
    return {"cols": cols, "rows": out_rows}


def write_json(filename, payload):
    path = os.path.join(DATA_DIR, filename)
    with open(path, "w", encoding="utf-8") as f:
        json.dump(payload, f, ensure_ascii=False, separators=(",", ":"))
    size_kb = os.path.getsize(path) / 1024.0
    print(f"  -> {filename} ({size_kb:.1f} KB)")


def main():
    wb = openpyxl.load_workbook(XLSX_PATH, data_only=True, read_only=True)
    print("Mevcut sekmeler:", wb.sheetnames)

    ilce_ozet = read_sheet_objects(wb, "Ilce_Ozet")
    el_haftalik = read_sheet_compact(wb, "Elektrik_Haftalik")
    el_saatlik = read_sheet_compact(wb, "Elektrik_Saatlik")
    el_neden = read_sheet_compact(wb, "Elektrik_Neden")
    su_aylik = read_sheet_compact(wb, "Su_Aylik")
    su_saatlik = read_sheet_compact(wb, "Su_Saatlik")
    su_mahalle = read_sheet_compact(wb, "Su_Mahalle")
    su_konumlar_raw = read_sheet_objects(wb, "Su_Konumlar")
    korelasyon = read_sheet_objects(wb, "Korelasyon_Matrisi")
    istatistik = read_sheet_objects(wb, "Istatistik_Ozet")

    # Clean Su_Konumlar: NEVER invent lat/lon; keep valid Istanbul coords only, else None
    su_konumlar = []
    ready_pins = 0
    missing_pins = 0
    for row in su_konumlar_raw:
        lat = row.get("lat")
        lon = row.get("lon")
        valid_coord = False
        try:
            if lat is not None and lon is not None:
                f_lat = float(lat)
                f_lon = float(lon)
                if 40.70 <= f_lat <= 41.70 and 27.80 <= f_lon <= 30.10:
                    valid_coord = True
                    lat = round(f_lat, 6)
                    lon = round(f_lon, 6)
        except (ValueError, TypeError):
            valid_coord = False

        if valid_coord:
            ready_pins += 1
        else:
            lat = None
            lon = None
            missing_pins += 1

        su_konumlar.append({
            "district": row.get("district"),
            "addr": row.get("calisma_yeri"),
            "mahalle": row.get("mahalle"),
            "count": row.get("outage_count") or 0,
            "hours": row.get("total_duration_hr") or 0,
            "reason": row.get("reason") or "",
            "lastDate": row.get("last_date") or "",
            "lat": lat,
            "lon": lon,
            "status": row.get("geocode_status") or ("OK" if valid_coord else "MISSING"),
        })

    # Strict verification sums (zero hallucination check)
    total_el = sum(int(d.get("el_outage_count") or 0) for d in ilce_ozet)
    total_el_0 = sum(int(d.get("el_momentary_0min") or 0) for d in ilce_ozet)
    total_el_gt0 = sum(int(d.get("el_count_gt0") or 0) for d in ilce_ozet)
    total_su = sum(int(d.get("su_outage_count") or 0) for d in ilce_ozet)

    meta = {
        "sourceFile": os.path.basename(XLSX_PATH),
        "convertedAt": datetime.datetime.now().strftime("%Y-%m-%d %H:%M"),
        "sheetsFound": wb.sheetnames,
        "hasSuSaatlik": len(su_saatlik["rows"]) > 0,
        "counts": {
            "districts": len(ilce_ozet),
            "elTotal": total_el,
            "elMomentary0": total_el_0,
            "elGt0": total_el_gt0,
            "suTotal": total_su,
            "elWeeklyRows": len(el_haftalik["rows"]),
            "elHourlyRows": len(el_saatlik["rows"]),
            "elReasonRows": len(el_neden["rows"]),
            "suMonthlyRows": len(su_aylik["rows"]),
            "suHourlyRows": len(su_saatlik["rows"]),
            "suMahalleRows": len(su_mahalle["rows"]),
            "suKonumlarTotal": len(su_konumlar),
            "suKonumlarReady": ready_pins,
            "suKonumlarMissing": missing_pins,
            "corrMatrixRows": len(korelasyon),
            "statsSummaryRows": len(istatistik),
        },
    }

    print("\n=== DOĞRULAMA ÖZETİ ===")
    for k, v in meta["counts"].items():
        print(f"  {k}: {v}")

    # Write individual 10 JSON files
    print("\nJSON dosyaları yazılıyor:")
    write_json("ilce_ozet.json", ilce_ozet)
    write_json("elektrik_haftalik.json", el_haftalik)
    write_json("elektrik_saatlik.json", el_saatlik)
    write_json("elektrik_neden.json", el_neden)
    write_json("su_aylik.json", su_aylik)
    write_json("su_saatlik.json", su_saatlik)
    write_json("su_mahalle.json", su_mahalle)
    write_json("su_konumlar.json", su_konumlar)
    write_json("korelasyon_matrisi.json", korelasyon)
    write_json("istatistik_ozet.json", istatistik)
    write_json("meta.json", meta)

    # Combined fast-load dashboard bundle (excludes 5989 street locations so initial paint is instant)
    bundle = {
        "ok": True,
        "meta": meta,
        "districts": ilce_ozet,
        "elWeekly": el_haftalik,
        "elHourly": el_saatlik,
        "elReason": el_neden,
        "suMonthly": su_aylik,
        "suHourly": su_saatlik,
        "suMahalle": su_mahalle,
        "corrMatrix": korelasyon,
        "statsSummary": istatistik,
    }
    write_json("dashboard_bundle.json", bundle)
    wb.close()
    print("\nDönüştürme başarıyla tamamlandı!")


if __name__ == "__main__":
    main()
