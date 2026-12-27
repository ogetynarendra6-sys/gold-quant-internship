"""Results of the US jobs, CPI, PPI and JOLTS releases for the Prediction page: big-moves/news/results.json.

Straight from the US Bureau of Labor Statistics (free, 25 questions a day), one question for all series. Called by update_news.py.
It asks once a day, and every 25 minutes while a release of the last 3 days is still missing. Months the BLS did not publish are left out.
"""
import datetime as dt, json, os, time, urllib.request

DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'big-moves', 'news')
# key: [(label, series, how)]
WANT = {
    'jobs': [('Jobs added', 'CES0000000001', 'diff'), ('Unemployment', 'LNS14000000', 'level')],
    'cpi': [('Month', 'CUSR0000SA0', 'mom'), ('Core, month', 'CUSR0000SA0L1E', 'mom'), ('Year', 'CUUR0000SA0', 'yoy'), ('Core, year', 'CUUR0000SA0L1E', 'yoy')],
    'ppi': [('Month', 'WPSFD4', 'mom'), ('Core, month', 'WPSFD49104', 'mom')],
    'jolts': [('Open jobs', 'JTS000000000000000JOL', 'million')],
}


def ask(series):
    y = dt.datetime.now(dt.timezone.utc).year
    body = json.dumps({'seriesid': series, 'startyear': str(y - 2), 'endyear': str(y)}).encode()
    req = urllib.request.Request('https://api.bls.gov/publicAPI/v1/timeseries/data/', data=body, headers={'Content-Type': 'application/json', 'User-Agent': 'Mozilla/5.0 (gold-hours research site)'})
    with urllib.request.urlopen(req, timeout=30) as r:
        res = json.loads(r.read())
    if res.get('status') != 'REQUEST_SUCCEEDED':
        raise RuntimeError(res.get('message'))
    return {s['seriesID']: s['data'] for s in res['Results']['series']}


def value(v, m, how):
    """v: {month number: value}. None when a month it needs is not there."""
    b = v.get(m - (12 if how == 'yoy' else 1))
    if m not in v or (how in ('diff', 'mom', 'yoy') and b is None):
        return None
    if how == 'diff':
        return f'{v[m] - b:+.0f}K'
    if how == 'million':
        return f'{v[m] / 1000:.2f}M'
    return f'{v[m]:.1f}%' if how == 'level' else f'{round((v[m] / b - 1) * 100, 1) + 0:.1f}%'


def table(data):
    out = {}
    for key, rows in WANT.items():
        V = []
        for label, sid, how in rows:
            v = {}
            for p in data.get(sid, []):
                if p['period'][0] == 'M' and p['period'] != 'M13':
                    try:
                        v[int(p['year']) * 12 + int(p['period'][1:]) - 1] = float(p['value'])
                    except ValueError:  # a month without a number is '-'
                        pass
            V.append((label, how, v))
        last = max((max(v) for _, _, v in V if v), default=None)
        out[key] = {} if last is None else {'%d-%02d' % (m // 12, m % 12 + 1): row for m in range(last - 3, last + 1)
                                            if (row := [[label, x] for label, how, v in V if (x := value(v, m, how)) is not None])}
    return out


def run(now=None):
    now = now or time.time()
    path = os.path.join(DIR, 'results.json')
    try:
        old = json.load(open(path))
    except Exception:
        old = {'tried': 0, 'got': 0, 'months': {}}
    ev = json.load(open(os.path.join(DIR, 'schedule.json')))['events']
    due = [e for e in ev if e['key'] in WANT and 120 < now - dt.datetime.fromisoformat(e['date']).timestamp() < 3 * 86400 and e['ref'] not in old['months'].get(e['key'], {})]
    if now - old['tried'] < 25 * 60 or not (due or now - old['got'] > 86400):
        return
    old['tried'] = int(now)
    try:
        old['months'], old['got'] = table(ask([s for rows in WANT.values() for _, s, _ in rows])), int(now)
    except Exception as ex:
        print('BLS results failed:', ex)
    json.dump(old, open(path, 'w'), indent=0)
    print('results', {k: max(v, default=None) for k, v in old['months'].items()})


if __name__ == '__main__':
    run()
