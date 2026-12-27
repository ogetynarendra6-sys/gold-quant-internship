"""Write big-moves/news/schedule.json: when the big US numbers come out, for the Prediction page.

The dates below were copied by hand on 27 Dec 2026 from the official calendars (see SOURCES). Run this again after editing them.
The impact levels are ours. No Forex Factory data is used here: its terms do not allow copying its calendar.
"""
import datetime as dt, json, os
from zoneinfo import ZoneInfo

NY, CHECKED = ZoneInfo('America/New_York'), '2026-12-27'
SOURCES = {
    'jobs': 'https://www.bls.gov/schedule/news_release/empsit.htm', 'cpi': 'https://www.bls.gov/schedule/news_release/cpi.htm',
    'ppi': 'https://www.bls.gov/schedule/news_release/ppi.htm', 'jolts': 'https://www.bls.gov/schedule/news_release/jolts.htm',
    'gdp': 'https://www.bea.gov/news/schedule', 'pce': 'https://www.bea.gov/news/schedule', 'retail': 'https://www.census.gov/retail/release_schedule.html',
    'fed': 'https://www.federalreserve.gov/monetarypolicy/fomccalendars.htm', 'press': 'https://www.federalreserve.gov/monetarypolicy/fomccalendars.htm',
    'minutes': 'https://www.federalreserve.gov/monetarypolicy/fomccalendars.htm', 'claims': 'https://www.dol.gov/ui/data.pdf',
    'ism': 'https://www.ismworld.org/supply-management-news-and-reports/reports/ism-pmi-reports/', 'isms': 'https://www.ismworld.org/supply-management-news-and-reports/reports/ism-pmi-reports/',
}
# key: (name, impact, New York time, release days of 2027, month of the first release's numbers)
MONTHLY = {
    'jobs': ('Jobs report', 'High', '08:30', '1-8 2-5 3-5 4-2 5-7 6-4 7-2 8-6 9-3 10-8 11-5 12-3', (2026, 12)),
    'cpi': ('CPI inflation', 'High', '08:30', '1-13 2-11 3-10 4-13 5-12 6-10 7-14 8-11 9-14 10-14 11-10 12-10', (2026, 12)),
    'ppi': ('PPI, producer prices', 'High', '08:30', '1-14 2-12 3-12 4-14 5-13 6-11 7-15 8-10 9-10 10-15 11-12 12-15', (2026, 12)),
    'jolts': ('JOLTS job openings', 'Medium', '10:00', '1-5 2-2 3-9 3-30 5-4 6-2 6-29 8-3 8-31 10-5 11-2 12-1', (2026, 11)),
    'gdp': ('GDP, growth', 'High', '08:30', '1-28 2-25 3-31 4-29 5-27 6-25 7-29 8-25 9-30 10-28 11-24 12-22', None),
    'pce': ('PCE inflation', 'High', '08:30', '1-28 2-25 3-31 4-29 5-27 6-25 7-29 8-25 9-30 10-28 11-24 12-22', (2026, 12)),
    'retail': ('Retail sales', 'High', '08:30', '1-15 2-17 3-16 4-16 5-14 6-16 7-16 8-16 9-16 10-15 11-16 12-15', (2026, 12)),
    # ISM has published only its January dates so far
    'ism': ('ISM factory index', 'High', '10:00', '1-5', (2026, 12)), 'isms': ('ISM services index', 'High', '10:00', '1-7', (2026, 12)),
}
FED = '1-27 3-17 4-28 6-9 7-28 9-15 10-27 11-17'  # the second day of each 2027 meeting
CLAIMS_EARLY = {dt.date(2027, 11, 11), dt.date(2027, 11, 25)}  # Thursdays that are holidays: the day before

out = []


def add(key, name, impact, day, clock, ref=None):
    h, m = map(int, clock.split(':'))
    out.append({'key': key, 'name': name, 'impact': impact, 'date': dt.datetime(day.year, day.month, day.day, h, m, tzinfo=NY).isoformat(), **({'ref': '%d-%02d' % ref} if ref else {})})


for key, (name, impact, clock, days, ref) in MONTHLY.items():
    for d in days.split():
        add(key, name, impact, dt.date(2027, *map(int, d.split('-'))), clock, ref)
        ref = ref and ((ref[0], ref[1] + 1) if ref[1] < 12 else (ref[0] + 1, 1))
for day in [dt.date(2026, 12, 9)] + [dt.date(2027, *map(int, d.split('-'))) for d in FED.split()]:
    if day.year == 2027:
        add('fed', 'Fed rate decision', 'High', day, '14:00')
        add('press', 'Fed press conference', 'High', day, '14:30')
    add('minutes', 'Fed meeting minutes', 'High', day + dt.timedelta(21), '14:00')  # the Fed's rule: three weeks later
day = dt.date(2026, 12, 31)
while day.year < 2028:
    add('claims', 'Weekly jobless claims', 'Medium', day - dt.timedelta(day in CLAIMS_EARLY), '08:30')
    day += dt.timedelta(7)

out.sort(key=lambda e: (dt.datetime.fromisoformat(e['date']), e['impact'] != 'High'))
path = os.path.join(os.path.dirname(__file__), '..', 'big-moves', 'news', 'schedule.json')
with open(path, 'w') as f:
    json.dump({'checked': CHECKED, 'until': '2027-12-31', 'sources': SOURCES, 'events': out}, f, indent=0)
print(len(out), 'events')
