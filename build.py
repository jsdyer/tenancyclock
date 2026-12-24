"""Rebuild the public extracts from the latest saved edition, offline."""
from pathlib import Path
import csv,datetime,hashlib,json,re
root=Path(__file__).resolve().parent
out=root/'web' if (root/'web').is_dir() else root
current=json.loads((root/'current.json').read_bytes())
raw=(root/current['edition']).read_bytes()
assert current['edition']=='edition-'+hashlib.sha256(raw).hexdigest()[:16]+'.json'
edition=json.loads(raw)
hearing=edition['first_hearing']
orders=edition['orders_by_month']
quarters=sorted({r['quarter_start'] for r in hearing})
assert len(quarters)>=14 and len(hearing)==len({(r['quarter_start'],r['form'])for r in hearing})
assert {r['form']for r in hearing}=={'L1','L9','L2','L4','L5','L10','T1','T2','T5','T6'}
assert len(quarters)==sum(r['form']=='L1' for r in hearing)
assert all(0<=r['mean_days']<=1500 and (r['within_standard_pct']is None or 0<=r['within_standard_pct']<=100)for r in hearing)
assert all(r['total']==sum(v for k,v in r.items()if k not in ('month','total')) for r in orders)
assert all(set(r)=={'month','L1','L2','L4','L9','T2','Other','total'} for r in orders)
links={r['quarter_start']+'-'+str(r['standard']):r['url'] for r in edition['provenance']['reports']}
assert all(url.startswith('https://tribunalsontario.ca/documents/')for url in links.values())
for name,rows in [('hearings',hearing),('orders',orders)]:
    with (out/(name+'.csv')).open('w',newline='')as f:
        writer=csv.DictWriter(f,fieldnames=list(rows[0]),lineterminator='\n')
        writer.writeheader()
        writer.writerows(rows)
(out/'data.js').write_text('const LTB='+json.dumps(dict(hearing=hearing,orders=orders,reports=links,checked=current['checked_utc'],exclusions=edition['provenance']['outside_year_excluded'],headers=edition['provenance']['internal_headers_skipped']),separators=(',',':'))+';\n')
print(len(hearing),'measurements',sum(r['total']for r in orders),'catalogue records')
