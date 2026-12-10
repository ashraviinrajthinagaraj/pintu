# Data kept with the app

`states.json`: Malaysia's 16 states and federal territories, simplified (to about a fifth of the
points, small islands dropped) from the [geoBoundaries](https://www.geoboundaries.org/) Malaysia
ADM1 release, which is drawn from OpenStreetMap.

© OpenStreetMap contributors. Available under the
[Open Database License](https://opendatacommons.org/licenses/odbl/1-0/); see
<https://www.openstreetmap.org/copyright>. This simplified copy is offered under the same licence.
Each state keeps only its name.

`along.json`: every toll plaza booth, toll gantry, speed camera, R&R and lay-by in Malaysia that
OpenStreetMap has, as short lists (`[id, lat, lng, …]`, the id's first letter for node, way or
relation). Rebuilt every Monday by `scripts/along-data.mjs` through
`.github/workflows/along-data.yml`. © OpenStreetMap contributors, under the same licence.

`wildlife.json`: the roads where wild elephants are known to cross, named in public reports (each
zone lists its sources), as lines along each road found by the public routing server (FOSSGIS
Valhalla) between the two towns, by `scripts/wildlife-data.mjs`. The lines are © OpenStreetMap
contributors, under the same licence.

`transit.json`: the Klang Valley's LRT, MRT, monorail and BRT lines (one way along each,
simplified to within 10 m) with their colours and stations, KTM's stations, and for each live bus
and train feed the area it covers and its routes' numbers, names and colours. Built every Monday
by `scripts/transit-data.mjs` from the GTFS timetables Prasarana, KTMB and BAS.MY publish on
[data.gov.my](https://developer.data.gov.my/realtime-api/gtfs-static), under
[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).

`sea/`: what the way across the sea is planned with (see the README's Ferries section), built
each month by `scripts/sea-data.mjs` through `.github/workflows/sea-data.yml`.
`sea/land/<x>_<y>.json` is the world's land in 10° squares, each piece with the number of the
land it's part of: from [Natural Earth](https://www.naturalearthdata.com/) (public domain),
with pieces joined by a long road bridge or tunnel counted as one, from OpenStreetMap.
`sea/ferries.json` is the ferries between different pieces of land: first the ones checked by
hand in Southeast Asia (`sea/checked.json`, kept by hand, with where each was seen sailing),
then every one OpenStreetMap has, except where it's known none sails. `sea/airports.json` is
the airports with scheduled flights, from [OurAirports](https://ourairports.com/data/) (public
domain). The ferries, terminals and bridges are © OpenStreetMap contributors, under the same
licence as above.

`sides/`: where traffic keeps to the left, in 10° squares (named by column and row from 180°W,
90°S): `index.json` lists the squares with land keeping left, and each square's file has every
country's outline in it, cut to the square, marked `left` or `right`, simplified to about 300 m
(flat lists of longitude, latitude) from [Natural Earth](https://www.naturalearthdata.com/)'s 1:10m
countries (public domain), by `scripts/sides-data.mjs` through `.github/workflows/sides-data.yml`.
Which countries keep left is listed in that script, checked against Wikipedia's "Left- and right-hand
traffic".

`countries/`: which country every point on land is in, in the same 10° squares: `index.json` lists
the squares with land, and each square's file has every country's outline in it (its ISO code and
rings, flat lists of longitude, latitude), cut to the square, simplified to about a kilometre from
Natural Earth's 1:10m countries (public domain), islands under about 5 km² left out, by
`scripts/countries-data.mjs` through `.github/workflows/countries-data.yml`.

The weather warnings and fires aren't here: they change every hour, so they're on the `alerts`
branch (`alerts/index.json` and a file for each 10° square with any), replaced each time by
`.github/workflows/alerts-data.yml`, and read from raw.githubusercontent.com.

`malls.json`: the outline of every mall in Malaysia, Singapore and Brunei that OpenStreetMap has as
a building or an area (`shop=mall`), each as `[id, name, ring, …]`, a ring being whole numbers: the
first point in hundred-thousandths of a degree (longitude, latitude), then each as the step from the
one before, simplified to within about 2 m. Rebuilt every Monday by `scripts/malls-data.mjs` through
`.github/workflows/malls-data.yml`. © OpenStreetMap contributors, under the same licence as above.

`holidays-abroad.json`: each country's national public holidays (outside Malaysia) for this year
and next, in English where there's an English name, from the
[holidays](https://github.com/vacanza/holidays) library (MIT licence), by
`scripts/holidays-abroad.py` through `.github/workflows/holidays-abroad.yml`, each month.
