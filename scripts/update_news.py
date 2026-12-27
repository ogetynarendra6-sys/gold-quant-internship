"""Refresh live news files for the Gold Hours site (run by GitHub Actions every 30 min).

Writes into big-moves/news/:
  week.json       this week's USD events from the Forex Factory public calendar feed
                  (+ actual values for BLS releases: jobs, CPI, PPI, JOLTS)
  headlines.json  latest gold / dollar / Fed headlines from Google News RSS
Standard library only.
"""
import json, os, re, time, urllib.request, urllib.parse, datetime as dt
import xml.etree.ElementTree as ET
from email.utils import parsedate_to_datetime

OUT = os.path.join(os.path.dirname(__file__), '..', 'big-moves', 'news')
UA = {'User-Agent': 'Mozilla/5.0 (gold-hours research site)'}
NOW = dt.datetime.now(dt.timezone.utc)


def get(url, data=None, headers=None):
    req = urllib.request.Request(url, data=data, headers={**UA, **(headers or {})})
    with urllib.request.urlopen(req, timeout=30) as r:
        return r.read()


def load(name, default):
    try:
        return json.load(open(os.path.join(OUT, name)))
    except Exception:
        return default


def save(name, obj):
    p = os.path.join(OUT, name)
    new = json.dumps(obj, indent=0, ensure_ascii=False)
    old = open(p).read() if os.path.exists(p) else ''
    if new != old:
        open(p, 'w').write(new)
        print('updated', name)


# ---------------- 1. Forex Factory weekly calendar (USD only) ----------------
old = load('week.json', {'events': [], 'bls_try': 0})
oldact = {(e['title'], e['date']): e for e in old.get('events', []) if e.get('actual')}
try:
    ff = json.loads(get('https://nfs.faireconomy.media/ff_calendar_thisweek.json'))
    events = [dict(title=e['title'], date=e['date'], impact=e['impact'], forecast=e.get('forecast', ''),
                   previous=e.get('previous', ''))
              for e in ff if e.get('country') == 'USD'
              and (e.get('impact') in ('High', 'Medium') or re.search(r'FOMC|Fed Chair|President .*Speaks', e['title']))]
except Exception as ex:
    print('FF feed failed:', ex)
    events = old.get('events', [])
for e in events:
    k = (e['title'], e['date'])
    if k in oldact:
        e['actual'] = oldact[k]['actual']
        e['abw'] = oldact[k].get('abw', 0)

# ---------------- 2. Actual values from BLS (official, free) ----------------
# FF title -> (series, how, higher_is_better_for_usd, months_lag)
BLS = {
    'Non-Farm Employment Change': ('CES0000000001', 'diffK', True, 1),
    'Unemployment Rate': ('LNS14000000', 'level%', False, 1),
    'Average Hourly Earnings m/m': ('CES0500000003', 'mom', True, 1),
    'CPI m/m': ('CUSR0000SA0', 'mom', True, 1),
    'Core CPI m/m': ('CUSR0000SA0L1E', 'mom', True, 1),
    'CPI y/y': ('CUUR0000SA0', 'yoy', True, 1),
    'Core CPI y/y': ('CUUR0000SA0L1E', 'yoy', True, 1),
    'PPI m/m': ('WPSFD4', 'mom', True, 1),
    'Core PPI m/m': ('WPSFD49104', 'mom', True, 1),
    'JOLTS Job Openings': ('JTS000000000000000JOL', 'levelM', True, 2),
}


def num(s):
    m = re.search(r'-?\d+(\.\d+)?', s or '')
    if not m:
        return None
    v = float(m.group())
    return v * (1000 if s.strip().endswith('M') else 1)  # M -> K units for JOLTS


pending = [e for e in events if e['title'] in BLS and not e.get('actual')
           and NOW > dt.datetime.fromisoformat(e['date']) + dt.timedelta(minutes=2)
           and NOW < dt.datetime.fromisoformat(e['date']) + dt.timedelta(days=3)]
bls_try = old.get('bls_try', 0)
if pending and time.time() - bls_try > 25 * 60:
    bls_try = time.time()
    series = sorted({BLS[e['title']][0] for e in pending})
    yr = NOW.year
    try:
        body = json.dumps({'seriesid': series, 'startyear': str(yr - 2), 'endyear': str(yr)}).encode()
        res = json.loads(get('https://api.bls.gov/publicAPI/v1/timeseries/data/', body, {'Content-Type': 'application/json'}))
        data = {}
        for s in res['Results']['series']:
            pts = [p for p in s['data'] if p['period'].startswith('M') and p['period'] != 'M13']
            pts.sort(key=lambda p: (p['year'], p['period']), reverse=True)
            data[s['seriesID']] = pts
        for e in pending:
            sid, how, up_good, lag = BLS[e['title']]
            pts = data.get(sid) or []
            if len(pts) < 13:
                continue
            rel = dt.datetime.fromisoformat(e['date'])
            exp = (rel.year * 12 + rel.month - 1) - lag
            got = int(pts[0]['year']) * 12 + int(pts[0]['period'][1:]) - 1
            if got != exp:
                print('BLS not updated yet for', e['title'], pts[0]['year'], pts[0]['period'])
                continue
            v = [float(p['value']) for p in pts]
            if how == 'diffK':
                val, txt = v[0] - v[1], f"{v[0] - v[1]:.0f}K"
            elif how == 'level%':
                val, txt = v[0], f"{v[0]:.1f}%"
            elif how == 'levelM':
                val, txt = v[0], f"{v[0] / 1000:.2f}M"
            elif how == 'mom':
                val = round((v[0] / v[1] - 1) * 100, 1); txt = f"{val:.1f}%"
            else:
                val = round((v[0] / v[12] - 1) * 100, 1); txt = f"{val:.1f}%"
            e['actual'] = txt
            fc = num(e['forecast'])
            a = num(txt)
            e['abw'] = 0 if fc is None or a is None or abs(a - fc) < 1e-9 else (1 if (a > fc) == up_good else 2)
            print('actual', e['title'], txt, 'forecast', e['forecast'])
    except Exception as ex:
        print('BLS failed:', ex)

save('week.json', {'updated': NOW.isoformat(timespec='seconds'), 'bls_try': bls_try, 'events': events})

# ---------------- 3. Headlines (Google News RSS) ----------------
TAGS = [('Fed', r'\bFed\b|Federal Reserve|FOMC|Powell|Warsh|rate (cut|hike)s?|interest rates?'), ('Dollar', r'dollar|\bDXY\b|greenback|Treasur(y|ys|ies)|\byields?\b'),
        ('Inflation', r'inflation|\bCPI\b|\bPPI\b|\bPCE\b'), ('Jobs', r'payrolls?|jobs report|\bNFP\b|unemployment|jobless'),
        ('Trade', r'tariffs?|sanctions?|trade (war|deal|talks)'), ('Oil', r'\boil\b|crude|OPEC'),
        ('Central banks', r'central bank|PBOC|reserve buying|\bRBI\b'), ('Geopolitics', r'\bwar\b|Iran|Israel|Russia|Ukraine|China|geopolit'),
        ('Gold price', r'gold|\bXAU|bullion')]
USD_TAGS = {'Fed', 'Dollar', 'Inflation', 'Jobs', 'Trade', 'Oil'}
# A headline about another country counts only when it also names the US side.
US = r"\bU\.?S\.?\b|\bUSD\b|America|\bFed\b|Federal Reserve|FOMC|Treasur|Trump|greenback|\bDXY\b"
ABROAD = (r'\b(UK|Britain|British|sterling|pound|euro|eurozone|ECB|German\w*|France|French|Europe\w*|Japan\w*|yen|BOJ|India\w*|rupee|RBI|Austral\w*|RBA|Canad\w*|loonie|'
          r'New Zealand|kiwi|RBNZ|Swiss|franc|SNB|Turk\w*|lira|Pakistan\w*|Philippin\w*|peso|Brazil\w*|Mexic\w*|Korea\w*|won|Uzbek\w*|Nigeria\w*|naira|South Africa\w*|rand|Argentin\w*|yuan)\b')
QUERIES = ['"US dollar" OR "Federal Reserve" OR Treasury yields when:1d', 'US inflation OR US jobs report OR tariffs OR oil price when:1d', 'gold price dollar OR Fed OR yields when:1d']
items, seen = [], set()
for q in QUERIES:
    url = 'https://news.google.com/rss/search?' + urllib.parse.urlencode({'q': q, 'hl': 'en-US', 'gl': 'US', 'ceid': 'US:en'})
    try:
        root = ET.fromstring(get(url))
    except Exception as ex:
        print('RSS failed:', ex)
        continue
    for it in root.iter('item'):
        title = (it.findtext('title') or '').strip()
        src = (it.findtext('source') or '').strip()
        if src and title.endswith(' - ' + src):
            title = title[: -len(src) - 3]
        key = re.sub(r'\W+', '', title.lower())[:60]
        if not title or key in seen:
            continue
        seen.add(key)
        try:
            ts = parsedate_to_datetime(it.findtext('pubDate')).astimezone(dt.timezone.utc)
        except Exception:
            continue
        tags = [t for t, rx in TAGS if re.search(rx, title, re.I)]
        usd = bool(USD_TAGS & set(tags)) and not (re.search(ABROAD, title, re.I) and not re.search(US, title))
        tags = tags[:2]
        items.append(dict(usd=usd, t=int(ts.timestamp()), title=title, src=src, link=it.findtext('link'), tags=tags))
items.sort(key=lambda x: -x['t'])
if items:
    keep = [x for x in items if x['usd']][:30] + [x for x in items if not x['usd']][:10]  # the live page shows only the first kind
    save('headlines.json', {'updated': NOW.isoformat(timespec='seconds'), 'items': sorted(keep, key=lambda x: -x['t'])})

# ---------------- 4. Results for the Prediction page's own calendar (official sources only) ----------------
try:
    import update_results
    update_results.run()
except Exception as ex:
    print('results failed:', ex)
