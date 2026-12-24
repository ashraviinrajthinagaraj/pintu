# The places in Overture Maps' latest release for the parts of the world Pintu
# keeps its own lists for, one a line, for scripts/places-data.mjs. Run by
# .github/workflows/places-data.yml: needs the duckdb package.
#
#   python3 scripts/places-extract.py out.tsv
import json, re, sys, urllib.request
import duckdb

# Least certainty taken: Overture gives each place how sure it is that it's there.
REGIONS = {
    'my': {'countries': ['MY', 'SG', 'BN'], 'box': [99.5, 0.8, 119.4, 7.6], 'sure': 0.5},
    'balkan': {'countries': ['AL', 'XK', 'MK', 'ME', 'BA'], 'box': [15.6, 39.6, 23.1, 45.4], 'sure': 0.5},
    'tr': {'countries': ['TR'], 'box': [25.6, 35.8, 44.9, 42.2], 'sure': 0.77},
}

listing = urllib.request.urlopen('https://overturemaps-us-west-2.s3.amazonaws.com/?list-type=2&prefix=release/&delimiter=/').read().decode()
release = sorted(re.findall(r'release/(\d{4}-\d\d-\d\d\.\d+)/', listing))[-1]
print('Overture release', release)

db = duckdb.connect()
db.execute("install httpfs; load httpfs; set s3_region='us-west-2'; set preserve_insertion_order=false;")
only = sys.argv[2].split(',') if len(sys.argv) > 2 else list(REGIONS)
with open(sys.argv[1], 'w', encoding='utf-8') as out:
    for region in only:
        r = REGIONS[region]
        w, s, e, n = r['box']
        rows = db.execute(f"""
            select names.primary, coalesce(addresses[1].freeform, ''), coalesce(addresses[1].locality, ''), bbox.xmin, bbox.ymin,
                   coalesce(taxonomy.primary, basic_category, ''), confidence, addresses[1].country, coalesce(sources[1].dataset, '')
            from read_parquet('s3://overturemaps-us-west-2/release/{release}/theme=places/type=place/*')
            where bbox.xmin between {w} and {e} and bbox.ymin between {s} and {n} and confidence >= {r['sure']}
              and coalesce(operating_status, 'open') not in ('permanently_closed')
              and names.primary is not null and list_contains({r['countries']!r}, addresses[1].country)""")
        count = 0
        while True:
            batch = rows.fetchmany(50000)
            if not batch:
                break
            for name, street, town, lng, lat, kind, sure, country, source in batch:
                clean = lambda x: re.sub(r'\s+', ' ', str(x)).strip()
                out.write('\t'.join([region, clean(name), clean(street), clean(town), f'{lng:.5f}', f'{lat:.5f}', kind, f'{sure:.2f}', country, source]) + '\n')
                count += 1
        print(region, count)
json.dump({'release': release}, open(sys.argv[1] + '.json', 'w'))
