#!/usr/bin/env python3
"""How long hosting credits last with crawlers. No network. credits.py <left> <days to renewal> <crawler pages a day> [credits a day by visitors]"""
import json, pathlib, sys
c = json.loads((pathlib.Path(__file__).parents[2] / 'coconenne-seo/project.json').read_text())['credits']
left, days, pages = map(float, sys.argv[1:4]); visitors = float(sys.argv[4]) if len(sys.argv) > 4 else 0
kept = c['pageKB'] / 1e6 * c['perGB'] + c['per10000Requests'] / 1e4; made = kept + c['renderSeconds'] / 3600 * c['perGBHour']
for name, each in (('stored pages', kept), ('every page made anew', made)):
    end = left - days * (pages * each + visitors); print(f"{name}: {pages * each:.2f} a day, {end:.1f} left at renewal", '' if end >= c['reserve'] else f"** below the reserve of {c['reserve']} **")
print('one deploy now is', 'possible' if left - c['deploy'] - days * (pages * made + visitors) >= c['reserve'] else 'NOT advisable')
