"""Build Ontario-wide monthly summaries in memory. No case files or personal records are saved."""
import collections, csv, datetime, hashlib, io, json, re, subprocess, zipfile
from concurrent.futures import ThreadPoolExecutor
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import quote, unquote, urljoin, urlsplit
from xml.etree import ElementTree as ET

CATALOGUE = 'https://data.ontario.ca/api/3/action/package_show?id=ltb-order-catalogue'
HEARINGS = 'https://tribunalsontario.ca/en/about/open-data/'
SEED = Path(__file__).resolve().parent
CODES = ('L1', 'L2', 'L4', 'L9', 'T2', 'Other')


def download(url):
    if urlsplit(url).netloc not in {'data.ontario.ca', 'tribunalsontario.ca'}:
        raise ValueError('Unexpected host')
    return subprocess.check_output(['curl', '-fsSL', '--proto', '=https', '--retry', '2',
                                    '--max-time', '100', '--max-filesize', '120000000', url])


def digest(raw):
    return hashlib.sha256(raw).hexdigest()


def order_counts(raw, year=2026):
    rows = csv.reader(io.TextIOWrapper(io.BytesIO(raw), encoding='utf-8-sig', newline=''))
    header = next(rows)
    if len(header) != 18 or not header[1].startswith('Applications/') or not header[15].startswith('Order Date/'):
        raise ValueError('Unexpected catalogue columns')
    months = collections.defaultdict(collections.Counter)
    duplicates = 0
    outside_year = 0
    for row in rows:
        if len(row) != 18:
            raise ValueError('Review column count')
        form, stamp = row[1].strip(), row[15].strip()
        if stamp == 'Received Date' and row[2] == 'Application Type':
            duplicates += 1
            continue
        if re.fullmatch(r'\d{4}-\d\d-\d\d', stamp) and not stamp.startswith(str(year)+'-'):
            outside_year += 1
            continue
        if not re.fullmatch(str(year)+r'-\d\d-\d\d', stamp):
            raise ValueError('Review year or date format')
        month = datetime.date.fromisoformat(stamp).strftime('%Y-%m')
        months[month][form if form in CODES else 'Other'] += 1
    if not months or (year==2026 and not set('2026-%02d' % n for n in range(1, 9)).issubset(months)):
        raise ValueError('Missing baseline month')
    out = []
    for m, counts in sorted(months.items()):
        if min(counts[k] for k in CODES) < 20:
            raise ValueError('Small group detected. Review before publishing')
        out.append(dict(month=m, total=sum(counts.values()), **{k: counts[k] for k in CODES}))
    return out, duplicates, outside_year


class Directory(HTMLParser):
    def __init__(self):
        super().__init__()
        self.reports = {}
        self.others = {}

    def handle_starttag(self, tag, attrs):
        if tag != 'a':
            return
        href = unquote(dict(attrs).get('href', ''))
        m = re.search(r'/reports/22 \d+ (20\d\d)-(01|04|07|10)-01_.*LTBAvgDay(?:FirstHearing|HearingOrder).*L1 & L9.*\.xlsx$', href)
        other = re.search(r'/reports/22 \d+ (20\d\d)-(01|04|07|10)-01_.*LTBAvgDay(?:FirstHearing|HearingOrder).*Other [Aa]pplications.*\.xlsx$', href)
        if m or other:
            target = self.reports if m else self.others
            m = m or other
            month = '-'.join(m.groups())
            if month >= '2023-01':
                url = urljoin(HEARINGS, quote(href, safe='/&():'))
                if target.setdefault(month, url) != url:
                    raise ValueError('Conflicting quarterly sources')


def workbook(item):
    start, url = item
    other = "Other" in url
    forms = ("T2", "T6", "L2", "T5", "T1", "L4", "L5", "L10") if other else ("L1","L9")
    limit = 30 if other else 25
    raw = download(url)
    with zipfile.ZipFile(io.BytesIO(raw)) as z:
        if sum(i.file_size for i in z.infolist()) > 5000000:
            raise ValueError('Review workbook format')
        strings = [''.join(t.itertext()) for t in ET.fromstring(z.read('xl/sharedStrings.xml'))]
        sheet = ET.fromstring(z.read('xl/worksheets/sheet1.xml'))
    if not any(f'{limit} business days' in s for s in strings):
        raise ValueError('Review service standard')
    stamp = datetime.datetime.strptime(start, '%Y-%m').strftime('%d-%b-%y')
    if not any(stamp in s for s in strings):
        raise ValueError('Mismatched reporting date')
    results = []
    for row in sheet.find('{*}sheetData'):
        cells = {}
        for c in row:
            value = c.findtext('{*}v')
            if value is not None:
                cells[re.sub('[0-9]', '', c.get('r'))] = strings[int(value)].strip() if c.get('t') == 's' else value
        if cells.get('A') in forms:
            if 'B' not in cells and 'C' not in cells:
                continue
            days, share = float(cells['B']), float(cells['C']) if 'C' in cells else None
            if not (0 <= days <= 1500 and (share is None or 0 <= share <= 1)):
                raise ValueError('Invalid hearing figures')
            results.append(dict(quarter_start=start, form=cells['A'], mean_days=round(days, 2),
                                standard_business_days=limit, within_standard_pct=round(100 * share, 4) if share is not None else None))
    keys = [r['form'] for r in results]
    if len(keys) != len(set(keys)) or not set(('T2','T6','L2') if other else forms).issubset(keys):
        raise ValueError('Missing group')
    return results, digest(raw), url


def main():
    directory = Directory()
    directory.feed(download(HEARINGS).decode('utf8'))
    if len(directory.reports) < 14 or set(directory.reports)!=set(directory.others):
        raise ValueError('Check quarterly directory')
    with ThreadPoolExecutor(3) as pool:
        sheets = list(pool.map(workbook, sorted(list(directory.reports.items()) + list(directory.others.items()))))
    info = json.loads(download(CATALOGUE))['result']
    resources = {}
    for resource in info['resources']:
        if resource['format'].upper() != 'CSV':
            continue
        label = re.fullmatch(r'LTB Orders: Jan (20[0-9]{2}) - Dec (20[0-9]{2})',resource['name'].strip())
        if not label or label[1] != label[2] or label[1] in resources:
            raise ValueError('Review annual resource names and overlaps before processing')
        resources[label[1]] = resource
    if '2026' not in resources or info['license_id'] != 'OGL-ON-1.0':
        raise ValueError('Review catalogue metadata')
    annual, orders = {}, []
    repeated = outside = 0
    for year,resource in sorted(resources.items()):
        raw = download(resource['url'])
        summary, headers, exclusions = order_counts(raw,int(year))
        if exclusions > 1 or headers > 1:
            raise ValueError('Unexpected exclusions, review release')
        annual[year] = dict(resource=resource['url'], sha256=digest(raw),
                            modified=resource.get('last_modified'),
                            outside_year_excluded=exclusions, internal_headers_skipped=headers)
        del raw
        orders.extend(summary)
        repeated += headers
        outside += exclusions
    if (SEED/'current.json').is_file():
        previous = json.loads((SEED/json.loads((SEED/'current.json').read_text())['edition']).read_bytes())
        if not {r['month']for r in previous['orders_by_month']} <= {r['month']for r in orders}:
            raise ValueError('Catalogue now missing previously published months')
        if not {r['quarter_start'] for r in previous['first_hearing']} <= set(directory.reports):
            raise ValueError('Missing previously published hearing quarter')
    out = {'orders_by_month': orders,
           'first_hearing': [row for pair, _, _ in sheets for row in pair],
           'provenance': {'order_catalogue': CATALOGUE, 'annual': annual,
                          'outside_year_excluded': outside, 'internal_headers_skipped': repeated, 'first_hearing_directory': HEARINGS,
                          'reports': [dict(quarter_start=rows[0]['quarter_start'], sha256=h, url=url, standard=rows[0]['standard_business_days']) for rows,h,url in sheets]}}
    data = (json.dumps(out, indent=2, ensure_ascii=False) + '\n').encode()
    dest = SEED / ('edition-' + digest(data)[:16] + '.json')
    if not dest.exists():
        dest.write_bytes(data)
    stamp = datetime.datetime.now(datetime.timezone.utc)
    record = json.dumps(dict(edition=dest.name,checked_utc=stamp.isoformat(timespec='seconds')),indent=2)+'\n'
    (SEED/'checks').mkdir(exist_ok=True)
    (SEED/'checks'/stamp.strftime('%Y%m%dT%H%M%SZ.json')).write_text(record)
    (SEED/'current.json').write_text(record)
    print(dest.name, sum(r['total'] for r in orders), 'catalogue rows,', len(sheets), 'quarterly workbooks')


if __name__ == '__main__':
    main()
