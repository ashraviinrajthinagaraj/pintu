"""Builds data/holidays-abroad.json: each country's national public holidays for
this year and next, in English where the source has it, so a drive that ends in
Thailand on Songkran (or anywhere else on a holiday) says so.

    pip install holidays && python3 scripts/holidays-abroad.py

From the `holidays` library (MIT licence, https://github.com/vacanza/holidays),
which works out each country's holidays by its own rules, lunar ones too.
Malaysia isn't in it: Pintu's own list by state (data/holidays.json) is used there.
"""
import datetime
import json
import pathlib

import holidays

def main():
    year = datetime.date.today().year
    years = [year, year + 1]
    countries = {}
    for cc in sorted(holidays.list_supported_countries()):
        if len(cc) != 2 or cc == 'MY':
            continue
        try:
            cls = holidays.country_holidays(cc)
            lang = 'en_US' if 'en_US' in getattr(cls, 'supported_languages', ()) else None
            days = holidays.country_holidays(cc, years=years, language=lang) if lang else holidays.country_holidays(cc, years=years)
        except Exception as err:  # one country's rules failing leaves the rest
            print(f'{cc}: {err}')
            continue
        listed = sorted((d.isoformat(), str(name)) for d, name in days.items())
        if listed:
            countries[cc] = [[d, name] for d, name in listed]
    for cc in ['TH', 'SG', 'ID', 'BN']:
        if cc not in countries:
            raise SystemExit(f'{cc} missing')
    out = {
        'about': "National public holidays outside Malaysia, for {} and {}, from the holidays library "
                 "(vacanza/holidays, MIT licence), which works them out by each country's own rules. "
                 "Dates of lunar holidays can move a day when announced. Built by scripts/holidays-abroad.py.".format(*years),
        'years': years,
        'countries': countries,
    }
    path = pathlib.Path(__file__).resolve().parent.parent / 'data' / 'holidays-abroad.json'
    path.write_text(json.dumps(out, ensure_ascii=False, separators=(',', ':')) + '\n', encoding='utf-8')
    print(f'{len(countries)} countries, {sum(len(v) for v in countries.values())} days; Thailand: {len(countries["TH"])}')

if __name__ == '__main__':
    main()
