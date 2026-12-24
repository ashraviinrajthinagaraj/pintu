# Pintu

A private navigation web app for a small group: a 3D map with your own vehicle on it,
place search, routes, stops along the way, fuel and charge planning, solat times, a
lane-by-lane road view and spoken
turn-by-turn directions in Bahasa Melayu, English, Chinese, Tamil, Turkish, Spanish, Russian and
Arabic. No accounts and no install file;
open the link and add it to the home screen.

It's plain HTML, CSS and JavaScript with no build step, so GitHub Pages can serve this
folder as it is.

## What it relies on

| Job | Service | Notes |
| --- | --- | --- |
| Map display | [MapLibre GL JS](https://maplibre.org/), loaded from a CDN | Version set in `js/config.js` |
| Map tiles | [OpenFreeMap](https://openfreemap.org/) | No key. No guarantee of uptime |
| Places by name | [Overture Maps](https://overturemaps.org) (from Meta, Foursquare, Microsoft and others), about 810,000 for Malaysia, Singapore and Brunei, 1 million for Türkiye and 130,000 for Albania, Kosovo, North Macedonia, Montenegro and Bosnia; made into small files each month on the `places` branch | CDLA Permissive 2.0, and Apache 2.0 for Foursquare's; credited in the settings |
| Place search | [Photon](https://photon.komoot.io/) public server, anywhere in the world | Fair use. Heavy use is throttled |
| Routing, lane arrows and lane counts | [Stadia Maps](https://stadiamaps.com/), then the [FOSSGIS Valhalla](https://valhalla.openstreetmap.de/) public server | See below |
| Rain, heat, fog and car wash forecast | [Open-Meteo](https://open-meteo.com/) | Free for non-commercial use, with credit |
| Waves on a ferry crossing, tides at a beach | [Open-Meteo's marine forecast](https://open-meteo.com/en/docs/marine-weather-api) (wave and tide models from Météo-France, ECMWF, DWD and others) | Free for non-commercial use, with credit; not for navigation, and less sure near the coast |
| Official warnings | [MET Malaysia via data.gov.my](https://developer.data.gov.my/realtime-api/weather) | 4 requests a minute. Open data, CC BY 4.0 |
| State boundaries | `data/states.json`, simplified from [geoBoundaries](https://www.geoboundaries.org/) Malaysia ADM1, which comes from OpenStreetMap | © OpenStreetMap contributors, [ODbL](https://www.openstreetmap.org/copyright). Kept with the app |
| Pump prices | [data.gov.my fuel prices](https://data.gov.my/data-catalogue/fuelprice), through the small server | Set weekly. 4 requests a minute, so the server keeps the answer 6 hours |
| Stops along the route | The map's own tiles first, then the [Overpass API](https://wiki.openstreetmap.org/wiki/Overpass_API) and Photon | See below. Results are cached for 15 minutes |
| Toll plazas, cameras and R&Rs | `data/along.json`, kept with the app and refreshed from OpenStreetMap every Monday by a GitHub workflow (`scripts/along-data.mjs`) | © OpenStreetMap contributors, ODbL. If the file can't be loaded, the [Overpass API](https://wiki.openstreetmap.org/wiki/Overpass_API) is asked instead. Toll fares are a short list in the app, see Tolls |
| Satellite photos (if chosen) | Maxar's, through [TomTom's Map Display API](https://docs.tomtom.com/map-display-api/documentation/raster/satellite-tile), via Pintu's server, anywhere | TomTom's key. 200,000 tiles a month free, no card. See Satellite map |
| Traffic lights, bumps and railway crossings | The [Overpass API](https://wiki.openstreetmap.org/wiki/Overpass_API), asked after the tolls, in small boxes along the routes | Too many to keep with the app. No more than two requests at a time |
| Singapore crossing photos | [data.gov.sg](https://data.gov.sg/datasets/354/view) traffic images (LTA) | Singapore Open Data Licence; credited under the photos |
| Heights of the ground, for hiking | [Terrain Tiles on AWS](https://registry.opendata.aws/terrain-tiles/) (Mapzen's "terrarium" tiles), straight from the phone | Open data from public-domain sources (SRTM and GMTED2010 from the USGS, ETOPO1 from NOAA); credited on the map and in settings |
| Street photos of a place | [Mapillary](https://www.mapillary.com/developer), photos people take along the road, asked through Pintu's server | Free key, kept on the server. Photos are CC BY-SA 4.0; each is credited with who took it, the licence and a link to it |
| Trips by bus and train | [Transitous](https://transitous.org/sources/), a free community journey planner fed with the operators' timetables (Prasarana, KTMB, BAS.MY, Rapid Penang, Singapore's LTA and more) and OpenStreetMap, asked through Pintu's server | For open-source, non-commercial apps; each request names Pintu and links here; no more than 600 searches a day from the server. Credited under the trips |
| Buses and trains (if shown) | Lines, stations and route names in `data/transit.json`, from the [GTFS timetables](https://developer.data.gov.my/realtime-api/gtfs-static) on data.gov.my, refreshed every Monday (`scripts/transit-data.mjs`); live positions from the [GTFS Realtime feeds](https://developer.data.gov.my/realtime-api/gtfs-realtime), asked for by the phone | Prasarana, KTMB and BAS.MY, CC BY 4.0, credited on the map. 4 requests a minute, so no more than one every 16 s |
| Solat times | [Waktu Solat API](https://api.waktusolat.app/), from JAKIM e-Solat; outside Malaysia (or if that's down), [AlAdhan](https://aladhan.com/prayer-times-api) | Neither run by JAKIM. AlAdhan works the times out by the method of the authority where you are. If neither answers, Pintu shows no times |
| Which mall a shop is in | `data/malls.json`: the outline of every mall in Malaysia, Singapore and Brunei, kept with the app and refreshed from OpenStreetMap every Monday by a GitHub workflow (`scripts/malls-data.mjs`) | © OpenStreetMap contributors, ODbL. See Places in a mall |
| Driving side | `data/sides/`: where traffic keeps left, in 10° squares, simplified from [Natural Earth](https://www.naturalearthdata.com/)'s 1:10m countries | Public domain. Rebuilt each quarter |
| Public holidays abroad | `data/holidays-abroad.json`, from the [holidays](https://github.com/vacanza/holidays) library | MIT licence. Rebuilt each month |
| Air quality abroad | [Open-Meteo Air Quality API](https://open-meteo.com/en/docs/air-quality-api) (Copernicus CAMS) | CC BY 4.0, credited on the haze row. Free, no key |
| Exchange rates | Bank Negara's middle rate at noon, from [data.gov.my](https://data.gov.my/data-catalogue/exchangerates_daily_1200) | CC BY 4.0. Kept for 12 hours |
| Haze (the API) | The Department of Environment's APIMS readings, as the [Malaysia IPU](https://github.com/ashraviinrajthinagaraj/malaysia-ipu) dashboard publishes them each hour (`data/readings.json` there) | The latest reading at each of 68 stations; nothing is said from readings over three hours old |
| Ways across the sea | `data/sea/`: land from Natural Earth, ferries from OpenStreetMap and checked by hand in Southeast Asia, airports from OurAirports, rebuilt monthly (`scripts/sea-data.mjs`) | See Ferries |

### Routing

Pintu tries Stadia Maps first and falls back to FOSSGIS. Stadia refuses until this
site's address is added to a free account, so FOSSGIS does the work until then.

FOSSGIS is a volunteer server. Its maintainers say it isn't meant for production
services, so treat it as a way to try Pintu, and move to Stadia for regular use:

1. Create a free account at [stadiamaps.com](https://stadiamaps.com/). Its free tier
   covers non-commercial use and needs no card.
2. In the dashboard, open **Manage Properties** and add your domain under
   **Authentication Configuration**. For this site, the subdomain is
   `ashraviinrajthinagaraj` and the domain is `github.io`.

Pintu needs no change: Stadia starts answering and is used from then on.

If both are down or busy, TomTom answers through the server's `/route`, which turns TomTom's
directions into the same shape as Valhalla's (`server/tomtom.js`): one line per leg, and each of
TomTom's turns as Valhalla's numbered kind, with street names, road numbers, exit numbers, signs,
roundabout exits, and toll and motorway stretches. Lane arrows and the speed limits Valhalla adds
aren't there, and points to pass through without stopping are left to TomTom.

### Stops

Public Overpass servers are often overloaded, so Pintu doesn't wait on them. It reads places
straight out of the map's vector tiles (`js/tiles.js`), nearest first, showing them as they
arrive. If the map shows, this works.

- The tiles only say a place of worship is one, not which kind, so a surau or mosque is
  recognised by its name. An R&R is also recognised by its name.
- Charging stations and R&Rs may be missing from the tiles, so those also ask Overpass and Photon
  (by kind), both at once, each shown as it answers: the public Overpass servers often take
  longer than the whole search may. For anything else, those two are asked only if the tiles
  found nothing or couldn't be read. Several kinds go to Photon in one `include`, commas between,
  meaning any of them (given separately, a place would have to be all of them, and none is).
- Drive-thrus come from a copy kept with the app (`data/drivethru.json`, see Drive-thrus), with
  no server asked; beyond Malaysia, Singapore and Brunei, from the servers like the rest.
- A whole search ends within about 22 seconds whatever the network does, with what it found,
  or an offer to try again.
- **What each adds to the drive**: "Menambah 6 min pada perjalanan", or "Hampir tiada tambahan
  masa", once the routing server has said: from a point on the route before it (not behind you),
  to it, and on to a point 15 km past it, less the drive between those two points, each point
  facing the way you're going (`js/detour.js`). Not there and back from one point: on a highway
  the routing server would go on to the next exit and turn round, both ways. Asked nine at a
  time, as the server times at most 100 pairs at once.

### The best order for errands

With two to eight stops you chose yourself, the plan asks the route server how long the drive is
between every pair of places (Valhalla's `sources_to_targets`), then tries every order of the
stops, keeping your start and the destination where they are (`js/errands.js`). If another order
saves at least 2 minutes and 5% of the drive, the plan offers it above the stops, with the new
order, and "Susun" puts them in it. A stop added later goes in its place along the new route.
Charging stops planned for an electric car keep their own order.

## Choosing where to start

The route screen has a start and a destination, either of which can be changed, or swapped.
A start can be searched for or chosen on the map. Away from a chosen start, the main button
previews the route as a simulated drive, and "drive to the start first" makes it the first stop
of a trip from where you are. Within 300 m of it, the trip starts as usual.

## Simulated drives

A simulated drive has a pause button, speeds from 1× to 30×, and a jump to the next turn or any
turn on a list. The trip line can be dragged or tapped to go anywhere, forward or back. None of
this counts as leaving the route. From 10× it's silent apart from arriving, and the lane view
is off. Ending the drive returns to the route screen with the plan unchanged.

## Languages

Settings has Bahasa Melayu, English, 中文 (Simplified Chinese), தமிழ் (Tamil), Türkçe, Español,
Русский and العربية. Everything on screen and every spoken direction is in the chosen language
(`js/i18n.js`, `js/instructions.js`), with distances, times and clocks written the way each is
(`js/format.js`). Malay and English come with the app; each of the others is a file in `js/lang/`,
fetched only by those who use it and kept for no signal. Arabic runs from right to left; the map,
the lanes and the turn arrows stay as they are on the road. Road and place names stay as the map
has them: in Russian, Arabic and Chinese, names in those letters aren't spelt out in Latin ones. The characters' jokes and the human voices are Malay and
English only: in the others Pintu speaks plainly with the phone's own voice, still at each
character's pitch and pace. Voice search and the morning alert follow the chosen language too.

## Voices

Settings has how much Pintu talks (full directions, or turns only) and who's talking. Each
character (`js/characters.js`) has its own lines and its own pitch and pace, in Malay and English.
They're all original. Characters from films are protected, so there are none here, but the
Trailer Voice and the Secret Agent are written in that spirit.

The instruction is never lost: it's said in full, jokes come after it where the next instruction
cuts them off, and at the moment of a turn a character says a word or two at most.

## Speed limit

Comes from the routing service with the lane counts, wherever OpenStreetMap has it. Where it
doesn't, nothing is shown rather than a guess. Over by more than 5 km/h for a few seconds, the
speed turns red and Pintu says so once.

## Speed cameras

AES and AwAS cameras come from OpenStreetMap (`highway=speed_camera`), from the copy kept with the
app (`data/along.json`), or asked for along the whole route if that can't be loaded
(`js/cameras.js`). A camera counts if it's mapped within 18 m of the
route. The warning shows from 300 to 800 m ahead, depending on speed, and is said once. Only mapped
cameras are known, so no warning never means no camera. On a drive that leaves Malaysia, Singapore
and Brunei, the part abroad is asked of a map server while driving too, not only on the plan.

### What the law there allows

A few countries don't allow camera warnings, and Pintu keeps to their law (`js/camera-law.js`, from
TomTom's "Are speed camera warnings legal?", Germany's StVO §23 (1c) and France's décret n° 2012-3):

- **Switzerland, Liechtenstein, Cyprus, North Macedonia and Kuwait**: none at all, on the map, in
  the plan's count or aloud.
- **Germany**: the driver mustn't use them, so they're given only in passenger mode.
- **France**: only "danger zones" may be shown. A camera there becomes the stretch of road it's in
  (2 km, or 4 km on roads of 110 km/h and more), the same fixed squares along the road for every
  camera, so where a zone starts says nothing about where the camera is. The warning says "Zon
  dalam 600 m", then how much of the zone is left; nothing is drawn on the map, and the camera can't
  be marked as gone.

Which country each camera is in comes from the countries' outlines (see Anywhere in the world);
where they can't tell, the country you're in decides. The plan lists the law for each country on the
way ("Undang-undang di laluan"), and it's said with the welcome as you cross into one. Turkey and
Malaysia allow camera apps; it's radar detectors, which Pintu isn't, that some countries ban.

### Average speed checks

Two cameras that time you between them (Turkey's "ortalama hız" corridors, Britain's average speed
cameras, Italy's Tutor, Austria's Section Control) are mapped in OpenStreetMap as an enforcement
relation with a start and an end (`js/average-speed.js`; 1,747 of them worldwide in December 2026).
Those on your way, in your direction, are asked for as you set off. Before one: "Semakan laju
purata dalam 300 meter, sepanjang 2 kilometer. Kekalkan purata bawah 50 sepanjang jalan." In it, the
warning shows your average since its start and how far it goes on, red when your average is over
the limit. Not in the countries above.

## Traffic and TomTom

Live traffic and a few other things come from [TomTom](https://developer.tomtom.com), always through
the server so the key stays there (`server/tomtom.js`). The app side is `js/traffic.js`,
`js/traffic-map.js` and `js/tomtom.js`. Everything is free within TomTom's monthly allowances.

- **Traffic on the map.** Roads coloured by speed against normal (green, orange, red, dark red),
  drawn on the side cars drive on, plus markers for accidents, floods, broken-down vehicles,
  roadworks, lane and road closures. Tiles are asked for no closer than zoom 14 and stretched beyond,
  and the server keeps each one a minute or two, which keeps requests down. While driving only the
  slow parts are drawn. A button on the map and a switch in Settings turn it off.
- **Jams and incidents on the route.** When a trip starts, and every 3 minutes while driving, the
  rest of the route goes to TomTom as up to 1,500 points; TomTom follows it with today's traffic and
  answers with each slow stretch and what caused it. The next one within 10 km shows on the driving
  screen and the HUD, is said once about 2.5 km before, and its delay is added to the arrival time.
  Holdups under a minute aren't mentioned, but accidents, floods, breakdowns, hazards and closures
  always are.
- **A quicker way round.** The same request asks TomTom for a better route that stays on the
  current one for at least 500 m. If it saves 3 minutes and 8% of the trip or more, Pintu asks the
  route planner to pass through points along TomTom's way (so turn-by-turn still comes from
  OpenStreetMap), checks it's about as long, and offers it: "Laluan lebih cepat: jimat 12 min",
  with Tukar and Kekal. Said no once, it only asks again if the saving grows by 5 minutes. Only on
  trips with no stops still to come.
- **Route choices with traffic.** Each option shows its time with today's traffic, tagged with the
  delay or "Trafik lancar"; the quickest now is chosen unless you've already picked one. The
  chosen route's traffic is used when the trip starts.
- **Leave by, from usual traffic.** With an arrival time set, TomTom works out when to leave from
  how traffic usually is at that hour.
- **Speed limits.** Once per trip (at most three times, with new routes), TomTom's speed limits
  along the route fill in wherever OpenStreetMap has none.
- **Addresses and shops.** Search also asks TomTom (its Fuzzy Search), which knows more street addresses, anywhere. When the
  search looks like an address (a number, "Jalan", "Taman" and so on), its answers come first.
- **Charging an electric car.** On a trip an electric car can't make in one go, "Rancang hentian
  cas" asks TomTom where to charge, for how long, and to what level, arriving everywhere with at
  least a tenth left. The chargers become stops on the trip. The battery size comes from the car's
  saved range and consumption; Type 2 and CCS2 plugs are assumed, at up to 100 kW.

A simulated drive asks for traffic once, at the start, and never for a quicker way. Traffic can be
switched off in Settings. Free allowances per month: about 20,000 route checks, 2,500 speed-limit
and charging plans, 20,000 address searches and 200,000 map tiles. TomTom's coverage is best on
highways and main city roads; it has accidents and roadworks, but not driver reports like Waze.

## Tolls

Each route option shows roughly how far it runs on toll roads, from the toll mark on each of
Valhalla's manoeuvres. Once the route is shown, one request to Overpass finds the toll plazas,
speed cameras and R&Rs along every route on offer (`js/along.js`), and the plan lists the plazas
in the order you reach them.

There's no open source for Malaysia's toll rates, and on PLUS and other closed-system highways
the fare depends on where you get on and off. So Pintu only prices a plaza on a highway that
charges a car (Class 1) the same fixed fare at every plaza, in both directions, and knows which
highway a plaza is on from the route number of the road the route takes there. Every other
plaza is counted but left unpriced: the plan then says "at least RM X" and how many plazas it
couldn't price, and never treats an unknown fare as free. The fares are in `js/toll-fares.js`:

| Highway | Route | Car fare | Since | Announced |
| --- | --- | --- | --- | --- |
| DASH | E31 | RM2.30 at each plaza | 1 Dec 2022 | [paultan.org](https://paultan.org/2022/11/30/dash-highway-toll-rates-announced-rm2-30-for-class-1-vehicles-at-all-toll-plazas-from-dec-1-2022) |
| LDP | E11 | RM2.10 at each plaza | 15 Oct 2015 | [paultan.org](https://paultan.org/2015/10/13/ldp-toll-rates-up-oct-15) |
| KESAS | E5 | RM2.00 | 14 Jan 2013 | [paultan.org](https://paultan.org/2013/01/14/kesas-highway-toll-charges-down-by-20-sen-to-rm2/) |
| BESRAYA | E9 | RM1.85 at each plaza | 1 Jan 2023 | [paultan.org](https://paultan.org/2022/12/31/kadar-tol-besraya-dan-lekas-diturunkan-berkuatkuasa-12-01-t-malam-1-jan-2023-menteri-kkr/) |

LDP and KESAS fares stay as they are until their concessions end
([paultan.org, April 2024](https://paultan.org/2024/04/04/toll-rates-for-kesas-sprint-smart-ldp-highways-to-remain-unchanged-for-the-next-10-years)).
When a fare changes, update its row in `js/toll-fares.js` and here. A highway can be added when
an official announcement gives one fixed car fare for all its plazas.

### Fares drivers paid

For the other plazas, Pintu asks when you arrive what you paid at each plaza it couldn't price
(0 where you only tapped in). The answers go to the hub (`/fares/add`) with the plaza's
OpenStreetMap id, the plaza before it on that trip, and the phone's random code; nothing else.
When a route passes such a plaza, the page asks the hub (`/fares`) and uses the answers given for
the same plaza coming from the same plaza before it, which is what a closed highway like PLUS
charges by. Answers from other entry points count only when they all agree, as at an open plaza.
The plan says how many fares came from drivers. Answers are kept for a little over a year.

## Traffic lights, bumps and railway crossings

After the tolls, a second Overpass request brings back traffic lights (`highway=traffic_signals`),
speed bumps (`traffic_calming` bump, hump, table or cushion) and level crossings
(`railway=level_crossing`) near each route. `js/road-features.js` keeps those on your own line,
counts a junction's lights once, and each route option shows how many lights it has. While you
drive, the next one ahead shows beside the speed, from a distance that grows with speed. A bump
is said when you're going faster than 30 km/h, a row of bumps once; a railway crossing is always
said; lights are only said if you switch that on in Settings. The next few within 900 m also
stand on the road on the map, upright like the real thing. Pintu knows where a light is, not
whether it's red: Malaysia's signal timings aren't shared openly. A route found while driving
asks for its own, and only things someone has mapped are known.

### School zones

The same request asks for schools (`amenity=school`) beside each route, placed by the middle of
their grounds, within 150 m of the road. While you drive, at the times children are arriving or
leaving (6:30 to 8 in the morning, 12:30 to 2:30 around midday, when one session ends and the
other starts, and 5:30 to 7 in the evening), a school ahead shows in yellow and black beside the
speed, and is said once: "Kawasan sekolah 200 meter di hadapan. Perlahan." On school days only:
Kedah, Kelantan and Terengganu keep Friday and Saturday as the weekend, and the rest of the
country, Johor included since 2025, Saturday and Sunday (`js/school.js`, the state you're in
from `data/states.json`). Not on a public holiday in that state, nor in the schools' term breaks
(see Holidays by state); the ministry's extra festive days off aren't known, so on those a quiet
school is still warned of. It's under the same switch as the bumps and crossings.

## Ferries

The route planner already takes ferries where there's no road: the car ferry to Langkawi, the
boats to Penang or Tioman on foot, and the route says "Naik feri" and "Turun dari feri" there.
The plan now has a line for each crossing (`js/ferries.js`): its name and the time on the water
("Feri Wantas RoRo: 2 j 21 min di atas air"), that the arrival time doesn't count waiting for
the ferry, and a "Jadual" link that searches the web for when it sails. No open timetable for
Malaysia's ferries exists to read the times from.

**Across the sea, anywhere** (`js/sea.js`): when the route planner finds no way by road or
car ferry (Kota Kinabalu, Labuan, Batam, Tioman or Jakarta from KL, or an island anywhere in
the world), Pintu looks for a way by the ferries that sail there, up to three crossings, and
shows it in place of routes, leg by leg: the drive to the terminal, each crossing (how long,
how often, whether your car can come or has to be parked, a passport if it's another country,
and where to find the times), the taxi or bus on from the other side, and the rest of the way.
The roads are dotted on the map, as rough lines (the real route comes when you go), and the
crossings are in sea blue. The big button is the first part of the way: "Pandu ke Stulang
Laut" plans the route to the terminal like any other. KL to Jakarta is the drive to Stulang
Laut, the boat to Batam and the PELNI ship to Jakarta, about 40 hours.

What it knows is in `data/sea/`, rebuilt each month by `scripts/sea-data.mjs` through
`.github/workflows/sea-data.yml` (three nights in a row, each carrying on from the last when the
map servers are slow; start it by hand after changing `checked.json`):

- Which island or continent a place is on, from Natural Earth's land (public domain), joined
  where a long road bridge or tunnel joins two pieces (OpenStreetMap), cut into 10° squares so
  the app loads only the one or two it needs.
- The ferries between different pieces of land. In Southeast Asia, the crossings between
  Malaysia, Singapore, Thailand, Indonesia and Brunei, and to Malaysia's islands, were checked
  by hand that they sail (`data/sea/checked.json`, each with where that was seen), and Pintu
  takes those first. Everywhere else, and where nothing checked goes, the ferries are
  OpenStreetMap's, and Pintu says "Dari peta terbuka: semak ia masih belayar".
- The airports with scheduled flights, from OurAirports (public domain).
- Road joins the map's bridges miss, set by hand (`joins` in `checked.json`): the Johor–Singapore
  Causeway (drawn as an embankment) and the Second Link (drawn in pieces that meet at sea), so
  Singapore is on the same land as the peninsula; and a few elsewhere (Øresund, the Great and
  Little Belt, the King Fahd Causeway). A checked landing just off the land map's coast, on land
  reclaimed since (Tanah Merah), counts as on the land beside it.

Checked in November 2026:

| Crossing | Cars? | How long | How often |
|---|---|---|---|
| Stulang Laut (JB) – Batam Centre | No | about 2 h | several a day |
| HarbourFront – Batam Centre, HarbourFront – Sekupang, Tanah Merah – Batam Centre | No | about 1 h | several a day |
| Tanah Merah – Tanjung Pinang; Tanah Merah – Bandar Bentan Telani (Bintan) | No | 2 h; 1 h | several a day |
| Telaga Punggur (Batam) – Tanjung Uban (Bintan) | Yes | about 1 h | several a day |
| Batu Ampar (Batam) – Tanjung Priok (Jakarta), PELNI's KM Kelud | No | about 32 h | about once a week |
| Menumbok – Labuan | Yes | about 1 h | several a day |
| Bakauheni (Sumatra) – Merak (Java) | Yes | about 2 h | day and night |
| Mersing – Tioman; Lumut – Pangkor | No | 2 h; 40 min | several a day |
| Kuala Besut – Perhentian; Merang – Redang | No | 40 min; 1 h | mostly March to October |
| Kuala Perlis – Kuah (Langkawi); Kuala Kedah – Kuah | No | about 1 h 15; 1 h 45 | three a day each since March 2026, cut from five for the price of diesel |
| Kuah (Langkawi) – Tammalang (Satun) | No | about 1 h 15 | once a day |
| Tawau – Nunukan; Tawau – Tarakan | No | 1 h; 3 h 30 | daily |

Where no ferry goes, it says so plainly rather than inventing one. No ferry has sailed between
the peninsula and Sabah, Sarawak or Labuan for decades (none of the map's are taken there
either); the Melaka – Dumai car ferry to Sumatra is still only planned; the KK – Labuan ferry
from Jesselton Point has been suspended since April 2026, so Labuan from KK goes by Menumbok;
and the Sandakan – Zamboanga ferry was stopped after a sinking in January 2026 (both left out of
the map's ferries too). A way round by other seas that takes days, when a flight goes straight
there, isn't offered as a way. Then, or when the way by sea takes more than eight hours, Pintu
offers flying: the nearest airport on each side, the drive to it, and a link to search the
flights (Pintu shows no flights itself). Ferries start and stop, so the checked list needs
looking over each year, as the festival dates do.

### Flying, door to door

Wherever Pintu offers flying (no ferry goes, the way by sea takes most of a day, or the road is
too long for the route planner to work out: "Terbang ke …"), it's the whole trip: the drive to
the nearest airport with scheduled flights on your side, about how long in the air (a guess from
the distance), about how long door to door with two hours at the airports, and the way on from
the airport at the other end. "Cari penerbangan" searches the flights (Pintu shows none itself);
the drive to the airport is the big button, and the car parks there come up as at any
destination. On a long drive (eight hours or more) where flying door to door would be clearly
quicker, the route screen offers it too: "Atau terbang: KUL ke BKI".

### Grab for the last bit

Where the car stays behind (after a ferry for people only, or a flight) and the way on is in
Southeast Asia, a "Grab" button opens Grab's booking screen with the drop-off already set
(`js/grab.js`). Grab doesn't publish a way for other apps to do this: the link is the one its own
adverts open the booking screen with, with the drop-off as other apps pass it. In case Grab
doesn't fill it in, the place's name is copied too, ready to paste.

## By bus, train and on foot

The **Transit** choice next to Kereta, Motor and Jalan plans the trip by public transport,
as Google Maps does: several ways there, each with when it leaves and arrives, how long
it takes, and a row of signs for the walks and every bus and train on the way, each in
its line's colour (the Kelana Jaya Line red, ETS yellow, Rapid KL's buses blue). Under each
is where and when the first one leaves, and, where the operator says, whether it's running
late. The trip chosen is drawn on the map: each ride in its colour, the walks dotted, and
a ringed dot wherever you get on or off.

Tapping one shows it step by step: the walk to the first stop (how long and how far), then
for each ride its number and line, which way it's going, where to get on (with the
platform, when known), how many stops and how long, and where and when to get off, down to
the last walk to the door. **Lebih awal** and **Lebih lewat** add earlier and later trips,
and the time can be **Bertolak pada** (leaving at) or **Tiba sebelum** (arriving by) a time
and day instead of now. Stops added for driving aren't part of these trips, which says so.

**Ingatkan saya bila hendak turun** (remind me when to get off) under the steps keeps the
screen on through the ride. It says which bus or train to catch and when, then, once on,
where to get off and how many stops are left. When yours is the next stop, the card turns
yellow, the phone buzzes and says "Bersedia untuk turun" with the stop's name, once. It
goes by the GPS where there is one, and by the timetable where there isn't: down in the
MRT's tunnels the train's times (live, where the operator shares them) say when it has
left the stop before yours. With a change on the way, it then says what to catch next.

Tapping a station or a bus stop on the map, or finding one by searching, shows its next
departures, as the boards at the station do: each line in its colour, where it's going,
the platform where known, and how many minutes until it leaves (live, with a green dot and
how late, where the operator shares that; struck through when cancelled). The board keeps
itself up to date while it's open, and when the signal goes it keeps what it had, saying
from when. Pintu's server finds Transitous's stop where you tapped (one of the same name
if there are several close by) and asks for its times (`server/departures.js`,
`/departures`); both are light questions for Transitous, and the stop is kept for a day.

The trips come from [Transitous](https://transitous.org), run by volunteers on the MOTIS
journey planner with the operators' own timetables: in Malaysia Rapid KL's LRT, MRT,
monorail, BRT and buses, the MRT feeders, KTM's Komuter, ETS and intercity trains, BAS.MY
Seremban and Kuching, and Rapid Penang and Kuantan; across the Causeway, Singapore's buses
and MRT; and much of the world besides. So Seremban to Marina Bay comes back as the ETS to
JB Sentral, a walk to the checkpoint, bus 160 to Kranji and the North-South Line, with each
walk between. Pintu's server asks for them (`server/transit.js`, `/transit`), so every
request says it's Pintu and where to find it, as Transitous asks, the phone's address stays
with Pintu, and the answer (nearly 300 KB for a long trip) is cut to what's shown. Each
phone may ask twelve times a minute, and the server no more than 600 times a day, within
the 720 Transitous allows without arranging more. Transitous keeps its logs for two days.

Transitous is free for open-source, non-commercial apps; that's why Pintu is under the MIT
licence (`LICENSE`). Places the timetables don't reach (BAS.MY in most towns, for now) get
no trips, and say so.

## Buses and trains

The bus button on the main map (under the satellite one) shows public transport. The LRT, MRT,
monorail and BRT lines are drawn in their own colours with a dot at each station, and KTM's
stations too. Closer in, each bus and KTM train is a dot in its route's colour, with a bus or
train on it and its number beside it; a tap says which route ("Bas 300 (Rapid KL): Terminal
Maluri ~ Lebuh Ampang. Kedudukan 20 saat lalu."). It stays on or off as left.

Where they are comes from data.gov.my's live feeds: Rapid KL's buses and MRT feeders, Rapid
Penang, KTM's Komuter, ETS and intercity trains, and BAS.MY in Kangar, Alor Setar, Kota Bharu,
Kuala Terengganu, Ipoh, Seremban, Melaka, Johor Bahru and Kuching (`js/transit.js`). The phone asks for them itself,
with no key, only for the feeds covering the part of the map on screen, and only when the map
is close enough to see them (zoom 11). The portal allows four requests a minute, so Pintu asks
for one feed at a time, no more than once every 16 seconds, each feed no more than every 30
seconds (as often as it changes), and leaves a feed alone for a minute and a half after a
refusal. A position more than ten minutes old is dropped. Nothing is asked for while you're on
the way somewhere, or with Pintu in the background. Somewhere no feed covers says so once.

**The real bus, on a stop's board.** A bus stop's next departures (see Departures) also say where
the next bus of each line on the board really is: "Bas sebenar: 1.6 km lagi, kira-kira 5 min", or
"sudah di perhentian" when it's there (`js/nearbus.js`). It's the nearest bus of that line within
10 km that's heading this way (facing within 75° of the stop; a bus standing still with no heading
counts only within 1.5 km). The time is a rough guess: the road a third longer than the straight
line, at the 18 km/h a city bus averages with its stops. A position over three minutes old says
how long ago it was seen instead. A tap shows the stop and the bus together, and only those buses
are drawn on the map, with the bus layer left off. Waiting for a bus on a trip by public transport
says the same under "Tunggu bas". The feeds are read the same way as for the layer, within the
portal's four requests a minute. The MRT feeders' live ids ("T155 Outbound") aren't their
timetable's, so the number in them is used.

The LRT and MRT have no live feed yet, so their trains aren't shown, only their lines. BAS.MY's
Kota Bharu and Kuala Terengganu timetables are empty for now, so their buses show without their
routes' names (only a number, where the feed gives one), over an area set by hand. Each
week a GitHub workflow (`.github/workflows/transit-data.yml`) reads the timetables again; a feed
that can't be read that week keeps last week's routes.

## Into and out of Singapore

A trip between Johor and Singapore goes over the Causeway (Tambak Johor) or the Second Link
(Laluan Kedua), and which is quicker changes by the hour. When the route plan goes over either,
it shows both (`js/crossings.js`): the trip over each, with today's traffic from TomTom, the
quickest marked, and "Guna" to take it. A route offered already that goes one way is used for
it; otherwise the route is asked for again through a point on that bridge, facing the way the
trip goes, so it doesn't take the other side of the road. Each crossing has the latest photo
from Singapore's own traffic camera there (LTA, through
[data.gov.sg](https://data.gov.sg/datasets/354/view), under the Singapore Open Data Licence),
and tapping it shows both of that crossing's cameras larger. The photos come straight from
data.gov.sg to the phone, about once every one and a half minutes at most, with no key needed.
Malaysia's own cameras at the checkpoints aren't open to use. With stops on the way, the card
isn't shown.

### What a Malaysian car pays in Singapore

When the route goes into Singapore, the route screen says what your car will be charged there
that day (`js/sgcost.js`): "Di Singapura hari ini: kira-kira S$40". A car registered in Malaysia
has no Singapore unit to pay ERP gantry by gantry, so it pays ERP as a flat fee for the day,
with the Vehicle Entry Permit, from the Autopass card on the way out (LTA, OneMotoring):

- Until 31 December 2026: VEP S$35 a day on weekdays (free on weekends and Singapore's public
  holidays, for the first 10 chargeable days each year, and entering from 5 pm and leaving by
  2 am); ERP S$5 a day.
- From 1 January 2027 (LTA, February 2026): VEP S$50 a day on weekdays, with no free days or
  hours; ERP S$10 for each ERP day (not Sundays or public holidays) for a car without an OBU.

It also says to apply for the Autopass card at least two weeks before, activate it online and
top it up beforehand, as there are no machines at the checkpoints. Singapore's public holidays
aren't counted, only said.

### The RTS Link

Driving into Singapore from Johor Bahru and around, the same row offers the RTS Link: the train
over the strait from Bukit Chagar to Woodlands North, about five minutes, with both countries'
immigration at Bukit Chagar and no VEP or ERP to pay. "Pandu ke stesen RTS Bukit Chagar" routes
there (the station as the map finds it, or where it's known to be). Before February 2027 it says
the service is due to start then (it was put back from the end of 2026); from then it also says
the hours, 6 am to midnight. Fares weren't set when this was written, so none is shown.

Until then, it offers KTM's Shuttle Tebrau from JB Sentral to Woodlands (about five minutes; tickets
sell out, so book early with KTMB), and the button drives to JB Sentral instead. The Shuttle Tebrau
is to end six months after the RTS Link opens (Bernama, April 2026).

## Beyond Malaysia

Pintu was made for Malaysia, but finding a place and going there work anywhere in the world:

- **Search** asks Photon twice at once (`js/search.js`): near you, as written there ("Tesco" is the
  one down the road), and worldwide in English, so "Bangkok" is the city and not a Bangkok Bank in
  KL, and "Hat Yai" isn't หาดใหญ่. A town, country, island or airport from the worldwide answer
  goes first; a shop far away isn't put among the ones near you. Places in Malaysia, Singapore and
  Brunei keep their own names (Masjid Negara, not "National Mosque").
- **Routes, stops on the way, Nearby, lanes and speed limits** come from OpenStreetMap, which
  covers everywhere.
- **Berbaloi singgah** and the **tour guide** ask Photon and Wikipedia for the road outside
  Malaysia, Singapore and Brunei (see Worth a stop and Tour guide).
- **Solat times** come from AlAdhan outside Malaysia, worked out by the method used there
  (Singapore's MUIS, Indonesia's Kemenag, JAKIM's own in southern Thailand), with no method named
  so AlAdhan picks it. It's asked when JAKIM's has no times (outside Malaysia it says there's no
  zone) or can't be reached.
- **Satellite photos** and TomTom's **address search** work anywhere.
- **Speed cameras, toll booths and R&Rs** on the road beyond Malaysia, Singapore and Brunei, which
  the copy kept with the app doesn't cover, are asked of a map server (Overpass) for just that part
  of the road (`partsAway` and `findAlong` in `js/along.js`), as one request; if it can't answer,
  the kept ones still show.
- **Driving on the right.** Thailand keeps left like Malaysia, but Laos, Cambodia, Myanmar, Vietnam
  and most of the world keep right (`js/sides.js`). On a route over such a border (the Friendship
  Bridge into Laos, say), the plan says from where traffic keeps right ("Pandu di sebelah kanan
  jalan selepas sempadan"), and it's said about 20 km before the border and again at it ("Mulai
  sini, pandu di sebelah kanan jalan. Belok kiri melintasi lalu lintas."). On that side the R&Rs
  and shelters you can turn into are on the right, the turns that cross the traffic (counted for a
  new driver's calmer route) are the left ones, a U-turn is made from the left lane, and at a
  roundabout it's the traffic from the left that goes first. Which side comes from `data/sides/`:
  the world in 10° squares, where each square with land keeping left has every country's outline
  in it, marked by side (so Vientiane, a kilometre across the Mekong from Thailand, is on its own
  side), simplified to about 300 m from Natural Earth's 1:10m countries (public domain), with the
  list of countries keeping left checked against Wikipedia's "Left- and right-hand traffic"
  (`scripts/sides-data.mjs`, `.github/workflows/sides-data.yml`). Only the squares the route goes
  through are fetched. It's asked
  for only when a route leaves Malaysia, Singapore and Brunei (all of which keep left); a stretch
  under 5 km either way is taken as the outline's roughness, not a border.
- **Public holidays abroad:** a drive that ends (or starts) in another country on one of its public
  holidays says so on the plan ("Cuti umum di Thailand: Songkran Festival"), and opening hours there
  use it. Each country's national holidays for this year and next are in
  `data/holidays-abroad.json`, worked out each month by the `holidays` library (vacanza/holidays,
  MIT licence; `scripts/holidays-abroad.py`, `.github/workflows/holidays-abroad.yml`), which follows
  each country's own rules, lunar ones too. The day is the one there: Thailand is an hour behind.
- **Thai names you can read.** A place in Thailand with no English name in OpenStreetMap is shown
  and said in English letters, as Thailand's road signs write them (the Royal Thai General System):
  วัดยางทอง is Wat Yang Thong, with the Thai beside it to match the signs (`js/thai.js`). The words
  most often in place names (วัด Wat, น้ำตก Namtok, ถ้ำ Tham, the provinces) are known by heart and
  the rest is read a syllable at a time by the rules of the script, so a rare name can be a letter
  or two from how it's said. Road names in directions, search results, Nearby, stops on the way
  and worth a stop all get it.

- **Who to call.** Outside Malaysia the SOS screen, the crash check and the walk-home watch call
  the number there (Thailand's ambulance 1669, with police 191 and fire 199 beside it; Laos 1195;
  Singapore 995), and 112, which reaches the emergency services from most mobile phones, where the
  country isn't listed (`js/countries.js`, from Microsoft's "Emergency numbers for countries" and
  SEAsia.co's list for Southeast Asia, September 2026). Which country you're in is known at once
  in Malaysia, Singapore and Brunei, and elsewhere asked of Photon's reverse lookup, at most every
  3 km or 10 minutes.
- **Arriving on their clocks.** Where you're going keeps a different time (Thailand, Laos and
  Cambodia are an hour behind), the arrival time is on the clocks there: "Sampai 3:30 PTG waktu
  Thailand". The time zone is the phone's own for that country, by longitude where a country has
  several (Bali keeps Makassar's time, Jakarta its own).
- **mph where the signs are.** In Britain, the US and a few others, the speed, the limit and the
  cameras' limits are in miles an hour; a limit OpenStreetMap writes as "30 mph" is read as such.
- **Saving data abroad** (on unless switched off): away from Malaysia on the phone's data, traffic
  and rain are looked at a third as often, the satellite photos are put away (and come back home),
  and the route's map isn't saved by itself. A route of 50 km or more has **"Simpan peta laluan
  sekarang"** on its plan, to save the map along it before you go, on Wi-Fi say, with how far it's
  got.
- **Where you're going, on the plan.** A drive that ends in another country (and doesn't cross one
  of Malaysia's own checkpoints, which have their own row) has a row for it: "Di Thailand", the
  clocks there against Malaysia's, who to call, the usual speed limits where no sign says otherwise
  (Wikipedia's "Speed limits by country", November 2026; shown, never used as the limit on the
  screen, where a guess would be worse than none), what the money there is worth in ringgit (Bank
  Negara's noon rates, for the currencies they give), and a few words in the language there, for
  Thailand, Laos, Cambodia, Vietnam and Indonesia, written as said (`js/phrases.js`).
- **Tolls abroad.** The plazas on the road beyond Malaysia, as OpenStreetMap has them: how many,
  how they're paid where the map says (cash, cards, contactless), and that Touch 'n Go isn't used
  there.
- **Haze abroad.** Beyond Malaysia, where DOE's stations don't reach, the air along the road (every
  60 km or so, and where it ends) is Open-Meteo's estimate from Copernicus (CAMS), as the US AQI on
  the same bands as Malaysia's IPU, credited "Open-Meteo (Copernicus CAMS), CC BY 4.0"
  (`js/air-abroad.js`). Northern Thailand's burning season, in March and April, is the one to know.
- **Halal abroad.** With "Halal sahaja" on, a chain (McDonald's, KFC and the like) isn't taken as
  likely halal outside Malaysia: JAKIM certifies its Malaysian outlets, not those there. The list
  says to look for the halal mark there.
- **Welcome, at any border.** Driving into another country (or back home), a card says so for a
  while, with the side of the road, the clocks, who to call, the usual limits and the money, and a
  short welcome is said with the number to call, where Malaysia's own checkpoints haven't just said
  theirs. Once for each country in half an hour, so a road along a border isn't welcomed back and
  forth.
- **Shortcuts in the Android app.** Holding Pintu's icon gives "Pergi rumah", "Pergi kerja",
  "Stesen minyak terdekat" and "Cari tempat", as the web app's own shortcuts do
  (`android-app/prepare.mjs`, read through Capacitor's App plugin).

What stays Malaysian, because the data is: pump prices, toll fares, MET Malaysia's warnings, public
holidays by state and the schools' breaks, the buses and trains kept with the app, and drive-thrus
kept with the app (outside Malaysia, Singapore and Brunei, those come from the map servers like any
other kind of place).

## Over a land border

When a route leaves Malaysia by land for Thailand, Brunei or Indonesian Borneo (`js/borders.js`),
the route screen says at which checkpoint ("Ke Thailand di Bukit Kayu Hitam"), when it's open,
whether you'd get there in time (and if not, when it opens again), the papers to bring, and
what's different on the other side. While driving it's said about 20 km before ("Sempadan
Thailand di Bukit Kayu Hitam, 20 kilometer lagi. Sediakan pasport dan dokumen kereta."), and
just after, the country you're in, which side to drive on and the number for the police.
Singapore has its own section, below.

Where the route leaves Malaysia is told by Malaysia's states (`data/states.json`): a stretch
outside them that's long, and near a checkpoint, is abroad; a bridge or a simplified coast isn't.

| Into | Checkpoints | Hours |
|---|---|---|
| Thailand | Bukit Kayu Hitam (6 am to midnight), Durian Burung (8 am to 6 pm), Pengkalan Hulu (6 am to 11 pm), Padang Besar (6 am to 10 pm), Wang Kelian (8 am to 7 pm), Rantau Panjang (6 am to 10 pm), Pengkalan Kubor and Bukit Bunga (6 am to 7 pm) | As published in 2025; the new Bukit Kayu Hitam–Sadao road opened on 11 July 2026 |
| Brunei | Sungai Tujoh, Tedungan, Pandaruan, Mengkalap | 6 am to 10 pm (Brunei's control posts, March 2026) |
| Indonesia | Tebedu (Entikong), Biawak (Aruk), Lubok Antu (Badau) | Not known: Pintu says to check |

What each asks of a Malaysian car:

- **Thailand** (Motorist's guide, August 2026): passports; the Thailand Digital Arrival Card,
  filled in within three days before; Thai compulsory car insurance; the car's registration; a
  letter from the owner if it isn't yours. Thai customs give a temporary import paper at the
  border, to keep until you leave. Police 191, ambulance 1669.
- **Brunei**: the tank at least three-quarters full, or no entry (from 1 April 2026); third-party
  insurance valid in Brunei, as for every car there (BDCB). Police 993, ambulance 991.
- **Indonesia** (BNPP): passports, IC, the car's papers, and a vehicle declaration to customs;
  foreign cars may only be driven within West Kalimantan. Police 110, ambulance 119.

All three drive on the left, as Malaysia does. The hours change at festive times, so Pintu
always says to check before you go.

**Fill up before the border** (`js/fillup.js`): the route screen names the last petrol station on
the way before it, and why: Brunei turns back a foreign car with less than three-quarters of a
tank; petrol costs much more in Singapore, and more in Thailand. While driving, it's said once,
about 15 km before that station.

**In ringgit** (`js/fx.js`): what the money there is worth ("฿100 = RM12.95"), and Singapore's
charges in ringgit too, from Bank Negara's middle rate at noon as
[data.gov.my](https://data.gov.my/data-catalogue/exchangerates_daily_1200) publishes it each
trading day (CC BY 4.0). Asked for at most twice a day, and kept for when there's no signal.

**Or by train** (`js/trains.js`): crossing into Thailand from Kedah or Perlis (Bukit Kayu Hitam,
Padang Besar, Wang Kelian, Durian Burung), the route screen also offers the train: KTM's ETS to
Padang Besar, then the State Railway of Thailand's trains, to Hat Yai (about 45 minutes, twice a
day) or on to Bangkok (once a day, in the evening), with both countries' immigration inside
Padang Besar station. It links to [KTMB](https://www.ktmb.com.my/) for the ETS and
[SRT's D-Ticket](https://dticket.railway.co.th/) for the Thai train, and says to check the
times. There's no through train from Malaysia: the Bangkok–Butterworth service agreed in 2025
hadn't started when this was written.

**A few words for over there** (`js/phrases.js`): "Frasa Thai" opens a short list for the road:
hello, thank you, how much, fill the tank, where's the petrol station, the toilet, halal food, not
spicy, and help, in Thai script with how to say it and what it means. Tap one to hear it in the
phone's Thai voice, or show the words to someone. For Indonesia, the words that differ from Malay
("Mobil saya": there, *kereta* means a train; *bensin*, *rumah sakit*, *bisa*). Brunei speaks
Malay, so none there.

## Wild elephants

Some roads run through forest where wild elephants cross, and hitting one is deadly for both.
OpenStreetMap has hardly any of these marked in Malaysia, so `data/wildlife.json` holds the
stretches named in public reports ([TCER](https://www.tcer.my/gajah-melintas/),
[The Star](https://www.thestar.com.my/metro/metro-news/2024/05/31/ensuring-safe-passage-on-our-roads-for-wildlife)):
Gerik–Jeli (the East–West Highway), Kluang–Mersing, Kota Tinggi–Mersing and Lahad Datu–Sandakan.
Each is a line along the road itself, found once by the public routing server between the two
towns (`scripts/wildlife-data.mjs`, run by `.github/workflows/wildlife-data.yml` when the list
changes). Gua Musang–Hulu Terengganu is also named, but OpenStreetMap's routing sends traffic
between those towns another way, so no route would pass it as mapped; it's left out for now.

A route that runs along one for a kilometre or more gets a yellow line in the plan ("Gajah liar
mungkin melintas", the stretch and its length, and to drive slowly, above all at dusk and at
night). While driving, it shows with the road warnings a minute and a half before (at least 2 km),
is said once, and stays shown with the distance left until the end of the stretch
(`js/wildlife.js`). A light, bump or crossing nearer still takes the space first.

## Fixing the map

The map is OpenStreetMap, and it misses things. While driving, the road report button also has
"Missing from the map? Add it here" for a traffic light, speed bump or speed camera, and tapping a
light, bump or camera warning asks "No ... here?" to take a wrong one away. These fixes go to the
hub (`/marks/add`: what, where, and the phone's random code) and are laid over the map for every
Pintu driver from the next route on (`js/marks.js`). They don't change OpenStreetMap itself: for
that, add the thing there too (Every Door or StreetComplete on Android), and Pintu will have it
from the map as well.

Pintu also learns traffic lights from your own drives (`js/stop-learn.js`). A stop like a red
light (still for 15 seconds to two and a half minutes, then on for 150 m without stopping again,
so not a jam) is kept on the phone. When you've stopped at the same spot on three different days
and the map has no light there, Pintu asks when you arrive whether there's one; yes adds it as a
fix. Nothing about these stops leaves the phone unless you say yes.

The Malaysian Highway Authority's own map lists toll plazas and R&Rs, but its site is "Hak Cipta
Terpelihara" with no permission to reuse its data, so Pintu doesn't use it.

## Without tolls

When a route has tolls, Pintu also asks Valhalla for the same trip without them and shows the
difference: how much longer it takes, how much further it is, and what it saves at the plazas
whose fare is known. With "Avoid tolls" on, it shows the other way round. One tap switches.
The other way is also drawn on the map, dashed, with its own label.

## Hiking mode

The mountain button on the main map (under the bus one) turns Pintu into a walking mode made for
hiking, and it stays that way, through reloads, until you end it.

- **The map** shows trails: paths and tracks, which is what most trails up Malaysia's hills are on
  the map, drawn dashed in brown, on the ground under the 3D buildings. A city's pavements and paved
  park walks are footpaths on the map too, so footpaths only count as trails when they're marked as
  earth or gravel; that keeps towns free of dashes. Every peak has a small brown triangle with its
  name and height ("Bukit Broga 400 m"), and the hills are shaded so you can see their shape.
- **How high you are** shows at the top, in metres above the sea, read from open terrain tiles for
  the ground under you (`js/terrain.js`), or from the GPS's own height, which is rougher, when there's
  no signal to fetch them. The tiles come straight from Amazon's open data, so Amazon sees which
  area they're for (as it would for anyone's map), and nothing else.
- **The hike so far**, at the bottom: how far up and down you've been, how far you've walked and for
  how long. Up and down only count as you move, and only once the ground has changed by a few metres
  (10 m for the GPS's height), so standing still or the GPS wandering doesn't add climbs. The way
  you've come is drawn in violet from where you started. All of it stays on the phone.
- **Back to the start** points the way with a big arrow, by the phone's compass (`js/compass.js`),
  and says how far: back along your own track (from the point on it nearest you, a little way
  towards the start, so it leads along the trail you walked; wandered off it, back to it first), or
  straight there. The arrow turns green when you face the right way. A phone without a compass has
  north at the top and the direction said in words, or takes the direction from your steps as you
  walk. **Route there** finds a way along the trails instead. The car's sheet has the same arrow,
  **Point the way**, for a car park that's a maze. **End hike** asks first once you've walked 200 m, since the
  track goes with it.
- **Routes** follow trails up to alpine hiking (`max_hiking_difficulty` 4), with hills welcome, and
  are timed by the slope rather than as a stroll on the flat, using Tobler's hiking function (about
  5 km/h on the level, slower up a steep hill, quicker gently down). The routing server sends the
  height every 30 m for this. The plan draws the climb, with how far up and down and the highest
  point, and warns if you'd get there after sunset or within half an hour of it, or if it's dark
  already, with the times (worked out on the phone for that place and day).
- **On the way**, the height and how much climbing is left sit at the bottom left, and the climb is
  drawn above the trip line with where you are on it.
- **Save for no signal**, in the plan, keeps a hike for the trail, where there's often no signal:
  the map and the shaded hills for a box 1.2 km around the route (terrain tiles as well as map
  pieces, `saveArea(..., { terrain: true })`), and the route itself, packed small (`js/trails.js`).
  It's then under **Saved trails** in the search while hiking, and opens as planned without asking
  the routing server: from where you are if that's within 300 m of the trailhead, or from the
  trailhead. It's listed with the saved areas in Settings, and deleting it there takes its route
  and its map together.
- **Tell someone when I should be back**, in the hike's panel: pick the time you'll be back by
  (half an hour before sunset is offered, or four hours on if that's sooner), and a link goes
  through the share sheet to someone you trust (`js/hikeshare.js`, `/hike…` in `server/hub.js`).
  Opening it shows your name, where you were last seen (sent once a minute whenever the phone has
  signal, with the way you've come since), and the time you'll be back by. **Tell me if they're
  not back** lets their phone be woken: if the hike isn't ended by that time, the server's
  five-minute schedule sends a notification ("isn't back from their hike", with when you were last
  seen), again an hour later ("call 999 and give their last known spot"), and "is back" once you
  end it. Their page then shows how late it is, a button to call 999, and directions to your last
  known spot. The time can be changed while hiking, which starts the warnings afresh. Your name,
  last position and track stay on the server until a day after the hike ends (two days at most).
  Notifications need a browser that allows them; on an iPhone, Pintu on the home screen.
- **Thunderstorms**: Malaysia's hills often have one by mid-afternoon, and a summit is the worst
  place to be in one. The plan asks Open-Meteo for the forecast where the hike goes highest
  (`js/storm.js`), finds the first hour in the next twelve with a storm forecast at 30% or more,
  and says what it means for a hike starting now, timed by the slope both ways and keeping a
  quarter of an hour to spare: don't go up (it comes before you'd get there), turn back by a time
  even if you're not there yet (no time for both ways), start down by a time (not much to spare at
  the top), or that you should be down before it. While hiking, the next storm where you are, if
  one is due in the next six hours, shows above the hike's buttons. No forecast means nothing
  said, never a clear sky.
- **GPX files**, the way hikers pass trails around (`js/gpx.js`). **Open a GPX file**, by Saved
  trails in the search, reads a track (its segments joined; or a planned route; or, failing both,
  the waypoints in order), with its heights where the file has them, and follows it as it is: one
  stretch from start to finish, timed by its slope like any hike, kept with the saved trails, and
  its map savable for no signal. A long recording is thinned to 5,000 points. Ending a hike offers
  **Save GPX**: the way you've come, with the heights along it, as a file (in the Android app, to
  the share sheet).

The car's things are put away while hiking: no food and fuel chips, no home and work buttons, and
the mode buttons in the plan give way to a line saying routes follow trails. Trails are only as
good as OpenStreetMap's mapping of them, so take a proper map, water and someone who knows the way
on anything serious.

## Walking, at night and in a wheelchair

Settings → Berjalan kaki has two switches for walking routes (not hikes):

- **Keep to lit streets at night** (on by default): from sunset to sunrise where you start, worked
  out on the phone, the routing server is asked to prefer streets with lighting (`use_lit`), even
  if it's a little further. The plan says so. It's only as good as the map's knowledge of which
  streets are lit.
- **I use a wheelchair**: walks avoid steps and go at a wheelchair's pace (the routing server's
  wheelchair walking, `type: wheelchair`), and trips by bus and train ask Transitous for
  step-free walking and only stops and trips known to take a wheelchair
  (`pedestrianProfile=WHEELCHAIR`). The plan says so, and that kerbs and ramps may not be on the
  map.

## By bicycle

**Basikal** sits between Motor and Jalan; the five ways of travelling are now pictures with
their names under them, so all fit across a phone. A bicycle route is asked of the routing
server as a town bike (Valhalla's "Hybrid"), kept to quieter roads, paths and lanes where it can
be and spared the worst hills. The plan says how much climbing and coming down there is ("Naik
80 m, turun 25 m"), and whether that's a hard ride (30 m or more up for each kilometre), from the
heights the routing server sends; walks get the same. Riding, guidance is spoken as for a car
but at a bicycle's speed, and there's nothing about fuel, tolls, parking, speed limits, cameras
or the back seat. Like walking, it isn't remembered for next time.

## Choosing a route

- **On the map:** each route has a label beside it with its time and its tolls: the total where
  every fare on it is known ("RM4.10"), at least that much where some aren't ("RM4.10+"), "Tol"
  where none are, or "Tiada tol". The label goes where its route is furthest from the others
  (`js/route-labels.js`). Tapping a label picks that route.
- **Speed cameras** on the chosen route are drawn on the map as violet badges, and while
  driving too. The camera button at the top right hides or shows them.
- **On each route:** when you'd arrive, the main roads, the number of cameras, which is
  quickest, and a bar showing where the traffic is (green clear, orange slow, red at a crawl or
  closed), once TomTom has said.
- **Storm warnings:** when MET Malaysia has a warning in force for a state the route goes
  through, the plan says so at the top, with when it ends and the districts it names there, and
  the map lights up those states with a storm on the route where it goes through them.

A full toll price, like "RM27.10" from Juru to Sungai Besi, needs every plaza's fare. Only
highways with one fixed car fare are in the app (see Tolls); the rest fill in as Pintu's drivers
say what they paid.

## New driver

For a P licence, or anyone who'd rather not be rushed: **Pemandu baru** in settings, for a car or a
motorbike (`js/calm.js`).

- **Calmer routes.** Malaysia drives on the left, so a right turn crosses the oncoming traffic and
  a U-turn crosses it and comes back. Each route counts them, and merges onto faster roads,
  roundabouts and other turns, into a score. The routing server is asked to charge 30 seconds for
  each change of road instead of its usual 5, so its routes stay on one road for longer. Of the
  routes on offer, the calmest is chosen first and marked **Lebih tenang** when it's clearly calmer
  than the quickest and not much slower (no more than a quarter longer, nor 12 minutes). Each route
  says its right turns and U-turns ("1 belok kanan, 1 pusingan U", or "Tiada belok kanan").
- **Directions sooner, and again.** Each turn is told further out (500 m in town, 1 km on main
  roads, 2.5 km on highways), told again nearer (200 m, 400 m, 1 km), and the last word comes early
  enough to check the mirror and change lane calmly.
- **What to watch for.** Before a right turn or U-turn, "Masuk ke lorong kanan awal-awal" (unless
  the lanes are mapped, when Pintu says which); at it, "Awas kenderaan dari depan". Before a
  roundabout, "Beri laluan kepada kenderaan dari kanan". Joining a fast road, "Semak cermin dan
  titik buta".

## Using less fuel

Of the routes on offer, the one that uses clearly least petrol (or charge, in an electric car)
gets a leaf: **Jimat minyak 12%** says how much less than the quickest, or just **Jimat minyak**
when the quickest is also the thriftiest. Nothing is marked when they're within 3% of each other.

Each route is costed in `js/eco.js` from what makes a car use more: its speed along every
stretch (pushing air at 110 costs far more than a steady 70), the turns where it slows almost to
a stop and pulls away again, the traffic lights along it (half of them a stop), the minutes lost
in jams with the engine running, and the hills, from heights every 100 m that the routing server
now sends with each drive (a heavier car or SUV pays more for those; an electric car gets some
back coming down and braking). That's then scaled so ordinary mixed driving uses exactly the
figure set for the car, so the litres and ringgit on each route, and in the plan, are for that
route rather than its length alone: up Genting costs more than the same distance on the flat.
It's an estimate, good for comparing one way with another.

## Along the way

Toll plazas, cameras, R&Rs and lay-bys come from `data/along.json`, so they show as soon as the
routes do. Asking a public map server for them along a long trip took 40 seconds to a minute
when tested, and often timed out. The copy is rebuilt from OpenStreetMap every Monday; a plaza
or camera added to OpenStreetMap shows in Pintu within a week.

The plan shows a line of the R&Rs (`highway=services`) and lay-bys (`highway=rest_area`) you can
pull into, with speed cameras if their warning is on. Malaysia drives on the left, so one mapped
on the right of the route is taken to be for the other direction and left out, unless it sits
right on the road. Tapping one shows when you'd reach it, and an R&R can be added as a stop.

## Home and work

Saved on the phone, set from the main screen or settings. With a position, each shows the journey
time and arrival clock, asked again after 5 minutes or a 500 m move.

## Driving report

After each real drive of a kilometre or more, the arrival screen gives a mark out of 100 and says
why (`js/drive-report.js`): sudden braking (losing more than 11 km/h a second, from above
20 km/h), sharp starts (gaining that fast), time more than 5 km/h over the speed limit where the
limit is known, and the top speed. Each sudden brake costs 8 marks and each sharp start 4; time
over the limit costs up to 40, as a share of the time the limit was known, so a long drive isn't
marked down for being long. It all comes from the GPS: no motion sensors, nothing new to allow.
A single odd GPS reading is ignored (speed is the middle of the last three) and changes are judged
over about two seconds. The figures are kept with the trip's line on the phone, and the monthly
summary shows the month's average mark, sudden brakes and time over the limit.

## Home-screen shortcuts

Holding Pintu's icon on the home screen offers Rumah, Kerja, Cari, Kereta and Minyak
(`shortcuts` in `manifest.webmanifest`). Each opens `./?go=…`: straight to the route home or to work
(or to setting it, if it isn't set), the search box, where the car is, or petrol stations nearby.
Phones only pick up shortcuts when Pintu is added to the home screen again, or after Chrome
refreshes its copy of the app, which can take a day.

## Saying where to go

The microphone beside "Nak ke mana?" and in the search box uses the phone's own speech service
(`js/voice-search.js`; on Android that is Google's, in Malay or English to match Pintu). "Rumah",
"pergi kerja", "kereta saya" and "stesen minyak terdekat" (and the English for each) go straight
there; anything else is searched for without the "bawa saya ke". When choosing a stop or a start,
what you say is only ever searched for.


### Results as you type

Each source's answers are shown as they come, rather than when the slowest has answered
(`js/find.js`): where you've been before at once; Pintu's own list of places next; OpenStreetMap's
by Photon after a 160 ms pause; and shops and street addresses from TomTom after 450 ms. What's
been on the screen for most of a second stays where it is, with later answers below it, so nothing
moves under a finger. Each result says how far it is.

Pintu's own list (`js/place-index.js`) comes from Overture Maps, taken each month by
`.github/workflows/places-data.yml` and sorted into files by the first three letters of each word
(five, and then squares of the map, for beginnings as common as "res"). "ori" fetches one file of a
few dozen KB; "oriental k", "oriental kopi ioi" and "orientel" are then found in it on the phone,
with nothing asked. GitHub sees which file was fetched, so the first letters and roughly where, not
the search. Left out: the less certain ones, the permanently closed, pages people made for their
own homes, and those pinned on a town's name with no street, which would take you to the wrong
place.

## Pump prices

The government sets Malaysia's pump prices every Wednesday and data.gov.my publishes them. The
server's `/fuel` passes on the newest week (`server/fuel.js`), and the phone keeps it for 12 hours
(`js/fuel-price.js`). A vehicle with no price typed in uses the official price for the fuel it
takes: RON95 BUDI95 unless RON95 at full price, RON97 or diesel is chosen. Each route choice
shows its cost, the plan says which price it used, and a price older than about two weeks says
how old it is. Electric cars need a price typed in, because charging prices differ by station.

## Monthly summary

Settings has "Ringkasan bulanan": each real drive leaves one line on the phone (`js/trips.js`):
distance, time, time below 10 km/h, the fuel cost at the price then, and the destination's name.
Simulated drives and walking aren't counted. The summary shows the month's distance, trips, a bar
for each day, driving time, time stuck, fuel cost, the longest trip and where you went most, with
the months before. Lines older than 13 months are dropped, it can be switched off, and "Padam
semua ringkasan" (two taps) deletes them.

### Your year

"Tahun 2026 anda", in the monthly summary and in settings, tells the year as road signs, tapped
through like stories: green like an expressway's, blue like any other road's (`js/wrapped.js`).
The distance (counted up once, with a bar for each month, and how many times that is the
North–South Expressway end to end, or the world round), the time on the road and stuck, the
fuel or charging cost, a map of the states you drove in lit up with a dot for each place you
went, the towns, the places you went most, your smoothest month (the best average driving mark,
from months with three marked drives or more) and furthest month, when you usually set off, the
day you drive most, your longest trip, the kilometres for work, and a last sign to share.

For this, each trip's line also keeps where it ended (to about 100 m), the states its routes went
through (`data/states.json`) and the town it went to when search said. Trips kept before that are
placed on the map by name, when the place is home, work or a recent search. It's all worked out
on the phone; nothing is sent. This year shows from five trips, "setakat ini" until December. A
year that's over is kept as its summary (`pintu.wrapped`, a few hundred characters), since the
lines behind it go after 13 months.

## Sharing a trip

While driving, "Kongsi" sends a link through the phone's share sheet. Whoever opens it sees
where you are, where you're going and when you'll arrive, updated every 15 seconds, and "dah
sampai" when you get there (`js/together.js`, `server/hub.js`). It ends when you arrive or stop
it, after 30 minutes without word from your phone, or after 12 hours at most. Your name is asked
once, the first time, and can be changed in Settings.

## Road reports

The orange button while driving reports police, an accident, a hazard, a jam or a closed road
where you are (`js/road-reports.js`). Everyone else whose route passes that spot, on the same side
of the road, sees it ahead and hears it once, and just after passing is asked "masih ada?".
Reports last from 45 minutes (a jam) to 6 hours (a closed road); "masih ada" keeps one going,
and two people saying it's gone, or whoever reported it, clears it. Each phone can make 12
reports an hour.

## Driving together

"Pandu bersama kawan" in the plan starts a convoy to that destination and sends a link. Friends
who open it join with their name, get the route there, and everyone sees everyone on the map, with
how far ahead or behind each is. Up to 12 cars; it ends 12 hours after the last move.

## Morning alert

Settings → Amaran pagi: on the days and at the time you choose, a notification says how long the
drive from home to work is today and how that compares with usual (TomTom's traffic, checked by
the server's five-minute schedule). "Only when it's slower than usual" keeps quiet on normal days,
and "Hantar contoh sekarang" sends one at once. This is the one feature that keeps something
of yours on the server: your home and work, until it's switched off. The notification itself
carries nothing; the phone asks the server what to show. On an iPhone it needs Pintu on the
home screen.

## The hub

`server/hub.js` is one Durable Object with its own small SQLite database, on Cloudflare's free
plan: shared trips, reports, convoys and morning alerts. Phones send plain text and the server
checks every figure; each connection gets 120 requests a minute. Notifications go only to the
known push services (Google, Apple, Mozilla, Microsoft). The key that signs them is made by the
hub the first time and kept there. Every five minutes it sends what's due and deletes what's over.
`.github/workflows/check.yml` checks the live server by hand: Actions → Check the server.

## Battery saver

With it on, the map is drawn at 1.5 times the screen's pixels instead of 2, at 30 frames a second
instead of 60, and without 3D buildings (`js/battery.js`). Directions, voice and GPS don't change.
"Auto", the default, turns it on when the phone says its battery is at 20% or less and not
charging; iPhones don't say, so there it only comes on when set to "Hidup".

## Parking

Car parks within 500 m of the destination come from the map's own tiles (`js/parking.js`).
Choosing one ends the drive there, and the walk to the door picks up from it.

## Leaving on time

Pick an arrival time in the plan and Pintu works out when to leave (`js/leaveby.js`), from the
route's time without live traffic.

**Ingatkan saya bila perlu bertolak** under it, when that's more than 10 minutes away, asks the
hub for a notification then (`js/leave-remind.js`, `/leave/set`), so Pintu can be closed. Only
two times are sent, when to remind and when you want to be there, never the place; the
notification says "Bertolak sekarang untuk sampai jam 9:00 PG". The hub looks every five
minutes, so it's asked for five minutes early. One for each phone, gone an hour after; the same
button cancels it. As with the parking reminder, it needs the browser's permission, and isn't in
the Android app yet.

## The best time to leave

On a drive of half an hour or more, the plan has **Bila patut bertolak?**. Opened, it charts how
long the drive takes leaving at each hour (`js/leave-times.js`): today, each of the next eight
hours; tomorrow and the day after, every two hours from 6 in the morning to 8 at night. The
times are TomTom's, from how traffic usually is on every road at that hour and day (its
`departAt`, asked through the server's `/traffic`), so a Friday-evening jam out of KL shows.
The quickest is green, and a line says when you'd arrive leaving then and how much quicker it
is than the busiest hour; tapping any other bar says the same for that one. Each bar is one
TomTom request, so nothing is asked until the row is opened, eight at most per day looked at,
and each day's answers are kept while the plan is open.

## Very long drives

The public routing server (FOSSGIS's Valhalla) won't work out a trip in one go when the straight
lines between its points add up to more than 1,500 km by car or motorbike, 150 km by bicycle or
100 km on foot (it said so when asked, November 2026). KL to Chiang Rai is about 1,880 km that way.
So when it refuses, Pintu asks for the trip in pieces and joins them into one route
(`js/long-trip.js`), with "Dikira dalam 2 bahagian" on the route:

- **Where to break it.** In Southeast Asia, at a town the main roads go through (Bangkok,
  Chumphon, Nakhon Ratchasima, and so on), found along a small map of the long roads town to town:
  the straight line from Singapore to Vientiane is out over the Gulf of Thailand, but the road goes
  round by Chumphon and Bangkok. Elsewhere, on a road found near the straight line (by the
  server's `locate`; never a ferry's line out at sea, and main roads first).
- **Not through the town, not out and back.** Each piece is asked for again from where the way on
  leaves the way there (a road found off the way: out to it and back), or else from 60 km short
  of it, so the way on can go round the town; kept if quicker. Those points are asked for facing
  the way the road goes, so there's no turning round there.
- **One route.** Where two pieces meet there's no arriving and setting off: the road simply goes
  on, as it would have if asked for whole. Stops you've added stay stops.

Up to five pieces (about 6,000 km by car); beyond that, or where no road goes, Pintu says so, and
offers flying. Only one route is offered for such a trip: the server can't offer others in pieces.

## Balik kampung

On a drive of 150 km or more, by car or motorbike, the plan has **Balik kampung? Rancang hentian**
(`js/kampung.js`). Pick when you'll leave, and it lays the drive out like a strip of expressway:

- **A rest about every two hours**, at an R&R where there's one near the mark (a lay-by if not;
  "find somewhere safe to stop" if neither is mapped), none in the last half hour. Twenty minutes
  each.
- **Solat:** JAKIM's times (AlAdhan's outside Malaysia) for the month you leave, where you start and where you're going (the
  first half of the drive by one, the second by the other). Each prayer is made at the first stop
  after it comes in, if one is within an hour and a half; if not, at an R&R reached in that time;
  if neither, it's listed where it comes in, to stop at a surau or mosque. A solat stop is 30
  minutes.
- **Berbuka:** in Ramadan (from the phone's Islamic calendar; the switch can turn it off), an R&R
  reached close to Maghrib, for 45 minutes.
- **Fuel:** with your car's range set and not enough for the drive, the last stop in reach, or an
  R&R before you'd run low.
- **When you'd arrive**, with all the stops counted.
- **The festive rush:** within six days before Hari Raya Aidilfitri, Aidiladha, Chinese New Year,
  Deepavali or Christmas, or three days after, a yellow sign says what the roads are like then,
  with the two days before and the last day off called out as the worst. The dates are the
  national holidays from the Prime Minister's Department's list, kept in `FESTIVALS` (update each
  year; the Islamic ones can move a day). The drive times come from usual traffic, and it says so.
- A checklist for before you go (tyres, oil, lights, Touch 'n Go, charger, water, sleep, telling
  the family), ticks kept for that day, and **Tambah hentian ke laluan** to put the rests on the
  route as stops.

### Over days, and over borders

A drive longer than a day's driving, or one over a land border (KL to Hat Yai and on to Bangkok,
Miri to Brunei), is planned the same way, over days (`js/roadtrip.js`): "Perjalanan jauh". The
plan is split into days of six, eight or ten hours' driving (chosen in the panel; eight to begin
with), each with its heading ("Hari 2 · Rabu, 2 Disember"). The night's stop is at an R&R or
lay-by if there's one within the last 45 minutes, otherwise where the hours run out, named after
the town it's near, with a link to search the hotels there on Google Maps; the next day starts
at 8 am, after at least eight hours. The borders on the way come into the plan with their
hours: one that would be shut when you got there means waiting for it to open, if that's two
hours or less, or the night before it. Solat isn't fitted into a trip over days, as its times
would move with each night: the panel says so.

## Junction views

Before a highway exit, ramp or fork (manoeuvre types 17 to 24), a picture shows the branch to take,
its exit number and signs, and how close it is: from 1.5 km on highways and 500 m elsewhere
(`js/junction.js`).

## The back seat

Arriving by car, Pintu ends with "Jangan lupa semak tempat duduk belakang" after "Anda telah
sampai", and the arrival screen says the same beside a seat, so a sleeping child, a pet or a bag
isn't left behind when the car is locked. Not after a ride on a motorbike, a walk or a pretend
drive. It's on unless turned off under **Tempat duduk belakang** in settings.

## Where's my car

When a real drive ends, Pintu remembers where (with an optional note, like a level or pillar),
shows it on the main screen and the map, and offers a walking route back. Tapping your own position
saves it by hand. Starting a drive within 300 m of it, or walking to it, forgets it. Kept for a week.

For paid parking, choose how long you paid for (30 minutes to 3 hours). The car shows when it ends
and how long is left, and ten minutes before, Pintu says so if it's open. When it's closed, the hub
sends a notification (`/remind/set`): cron runs every five minutes, so it arrives between five and
ten minutes before, and its words are worked out when it's sent. Notifications need the browser's
permission and don't work in the Android app yet, where only the in-app reminder runs.

## Touch 'n Go

Type your card balance once in Settings. On a route with tolls, the plan says whether it covers the
fares Pintu knows, or might not when some fares are unknown, and it's said again as the drive
starts. After a real drive, the known fares of the plazas you passed are taken off, and the balance
is marked as a guess until you type it again (`js/tng.js`).

## Emergency

The red SOS button, on the map and while driving, opens a sheet with a button that calls 999, your
coordinates in large type to read out, a button to send a map link of where you are, and the three
nearest hospitals (`amenity=hospital`: clinics are left out), each a tap away from a route.

### Crashes

While driving a car or riding a motorbike (not on a practice drive), Pintu watches for a crash
(`js/crash.js`): a knock of 3.5 g or more felt by the phone's motion sensor, and within a few
seconds the car going from 25 km/h or more to a near stop. A pothole doesn't stop you, braking
hard doesn't knock like that, and a phone dropped in a slow car wasn't going fast enough. Where
the phone has no motion sensor, it takes a stop from 50 km/h or more to nothing within 2.5 seconds,
still stopped 4 seconds later: past what brakes can do.

Then the screen turns into a yellow warning sign: **Adakah anda OK?**, counting down from 30, with
the question spoken and the phone buzzing every 10 seconds. **Saya OK** puts it away and the drive
carries on (not asked again for a minute and a half). **Minta bantuan sekarang**, or no answer,
opens the SOS sheet with the 999 button and your coordinates, and tells your emergency contacts.

**Emergency contacts** are set up in Settings, **Kemalangan**: "Jemput kenalan kecemasan" sends a
link through the share sheet. Whoever opens it and allows notifications is woken by the hub
(`server/hub.js`, guards) if a crash goes unanswered: "Ash mungkin terlibat dalam kemalangan",
opening to a map of where it was, with 999 and a route there. "Saya OK sebenarnya" on the SOS
sheet tells them you were fine after all. Up to five people; "Hantar ujian" sends them a test
that says it's a test. Nothing is sent unless a crash goes unanswered: no trips, no positions,
just the one spot at that moment, kept 24 hours. The switch turns it all off.

## Dashcam

Settings, **Kamera papan pemuka** (off until switched on): while driving a car or riding a
motorbike, the phone's back camera records the road, with the phone in a holder and the camera
facing ahead (`js/dashcam.js`). It records in 30-second pieces, each one playable on its own, and
keeps only the last few in memory: nothing is written anywhere unless a clip is saved. The red
button on the driving screen saves one, and so does a crash check (see Crashes): the two minutes
before and the 30 seconds after, about 15 MB a minute, kept on the phone in IndexedDB. No sound is
recorded.

**Klip tersimpan** lists them, newest first, with when, how long, the speed and where. Each plays
in Pintu, piece after piece; **Kongsi** hands the pieces to the share sheet (in the Android app,
written to its cache a piece at a time and shared with `@capacitor/filesystem` and
`@capacitor/share`; in a browser, through the Web Share API, or saved as downloads where there's
no share sheet). Past 20 clips the oldest go, except a crash's. It records as MP4 where the phone
can, WebM otherwise. The camera stops if another app takes it, and Pintu says so. The Android app
asks for the camera (`android.permission.CAMERA`, with the camera not required to install).

## Long, steep ways down

`js/hills.js`. The routing server sends a height every 100 m with each route (asked for anyway, for
the fuel the hills cost). Smoothed a little (the ground beside a cutting or under a bridge makes
single heights jump), a way down runs from a top to the lowest point after it, and ends where the
road climbs again by more than 30 m. One that drops 250 m or more at 4% or more on average (Genting,
Fraser's Hill), or 600 m or more at 2% or more (the old road down from Cameron Highlands to Tapah),
is in the plan with its road, how far from the start it begins, how far down, over how long and how
steep on average, and what to do: a low gear (L, S or 2) so the engine holds the car back and the
brakes only now and then, not all the way down; on a motorbike both brakes together; on a bicycle,
slower before the bends. On the road it's shown 600 m before the way down starts, and said once.

## Sun in your eyes

`js/glare.js`. Where the sun is in the sky is worked out for any time and place (the usual
astronomy formulas, well within a degree; nothing is asked of anyone). Every 250 m along a route,
at the time you'd be there (leaving now, or by the arrive-by time, slower by the traffic), the sun
counts as in your eyes when it's between half a degree and 25° up (under the visor) and within 25°
of the way you're going. Stretches less than 800 m apart are one; under 1 km aren't counted. With
2 km or more of it, the plan says how much, on which road and from when ("11 km dengan matahari
rendah di depan, kebanyakannya di NKVE, dari 6:50 ptg"), and, if leaving half an hour or an hour
earlier or later (not a time already gone) cuts it to well under that, when to leave instead;
otherwise to have sunglasses ready and the visor down.

On the road, the stretches are worked out again each minute from where the sun is then, and one of
2 km or more is shown and said once, a kilometre before it starts ("Matahari rendah di depan untuk 8
kilometer seterusnya"), when no light, bump, crossing or elephants need the space.

## Sharp bends

`js/bends.js`. From the route's own shape, looked at every 10 m: a bend whose circle through points
25 m either side is 90 m across or less, that turns you 40° or more in all, and is 20 km/h or more
slower than the road there (from the routing server's times) is a sharp bend, with a safe speed for
it (2.6 m/s² sideways, rounded down to the nearest 10 km/h). Within 45 m of a junction it's a turn,
said as one already, not a bend. Bends 300 m apart or less are one series ("selekoh
berturut-turut"). The plan says how many, on which road, and the slowest; on the road each is shown
250 m before and said once ("Selekoh tajam ke kiri di hadapan. Perlahan ke 30.").

## The wrong way

`js/roadlines.js`, from the roads in the map's own tiles (already on the phone to draw the map).
Going 150° or more against a one-way motorway, trunk or main road (or its ramp) within 12 m, with
nothing within 25 m going your way (the other side of a dual carriageway, a GPS a little off), on
three readings in a row over 40 m or more: a red banner, and "Arah bertentangan!" said at once,
whatever else is being said. Once, and again only after it's been put right. Small one-way roads
are left out: GPS isn't sure enough there.

## Lights on

For a car (a motorbike's are on all the time): "Hari mula gelap. Hidupkan lampu." as the sun goes
down where you are, once a drive; "Terowong di hadapan" 300 m before a tunnel by day (Menora, SMART,
Genting Sempah), found in the map's roads 1.5 km ahead, looked for again every 500 m; and "Hidupkan
lampu" after a rain warning. Said when nothing else is.

In a car, a tunnel of 400 m or more also gets "guna udara dalaman": set the air to recirculate,
so the traffic's fumes stay out, by night as well as by day (TU Graz on tunnel air, "Ein Tunnel
ist kein Luftkurort"; some cars, Hyundai's among them, do it by themselves before a tunnel).
Once the tunnel's end, found in the map's roads, is 150 m behind, "Boleh guna udara luar semula",
unless the air outside is hazy (see Haze), when it's better kept in.

## Roads you know

`js/familiar.js`. Each real drive (not simulated) notes the roads it went along, and which way:
patches about 200 m across, in eight directions, noted every 100 m, once a drive. A patch driven on
three different drives is known. On a route that's 80% known or more, a turn on a known patch isn't
said, nor the turns before it; one somewhere new is said as ever, and so are the stops, the arrival
and every warning. The plan says so, with "Beri arah seperti biasa" to have them said this time; settings,
"Senyap di jalan biasa", turns it off. Kept on the phone only (with "Simpan ringkasan perjalanan" on).

## Tour guide

`js/tour.js`. With "Pemandu pelancong" on in settings (off by default), on a drive of 30 km or
more: the towns, sights, peaks, caves and waterfalls near the route with a Wikipedia article in the
language Pintu speaks (from their `wikipedia` tags in OpenStreetMap), at least 8 km apart. Coming
up to one, when nothing else needs saying and no more than every 8 minutes, the first sentence of
its article is said ("Di sebelah kanan, Rawang. Rawang ialah sebuah bandar di daerah Gombak,
Selangor."), credited on screen to Wikipedia (CC BY-SA).
They come from the same copy kept with the app as "Berbaloi singgah" (`data/sights.json`, which
also keeps the towns and peaks with an article, and each place's title in every language there is
one), and those within 3.5 km of the road (towns) or 2.5 km (the rest) are told about. Only if the
copy can't be had are the map servers asked, 80 km of road at a time.
Beyond Malaysia, Singapore and Brunei, Wikipedia is asked itself, for its own articles within
10 km of points every 15 km along the road there (at most forty), in the language Pintu speaks
(`tourAbroad` in `js/abroad.js`). Malay Wikipedia has few articles abroad, so in Malay there's
less to tell there than in English.

## The road sign quiz

`js/quiz.js`. In settings, ten questions at a time on Malaysia's road signs (the shapes and colours
of warning, prohibition, mandatory, expressway and tourist signs, drawn plainly) and road rules
(the national speed limits, the alcohol limit, child seats, PLUSLine), each answered with why and
a link to where it's written: Wikipedia's "Road signs in Malaysia" and "National Speed Limits
(Malaysia)", paultan.org on the 2020 law and child seats, PLUS on PLUSRonda. Written for Pintu,
not taken from JPJ's question bank. The best score is kept.

## Road rules over the border

Into Thailand or Singapore, the plan lists the road rules that differ there, with where they're
from; crossing, they're said with the welcome. Thailand: 90 km/h outside towns, 80 in towns (many
provinces 50 or less), 120 on motorways where signed; a Malaysian (ASEAN) licence accepted, with an
IDP for Customs; seat belts, helmets (TAT; Wikipedia, "Speed limits in Thailand"; motorist.my).
Singapore: 50 km/h unless signed, 30 or 40 in Silver Zones (LTA).

## Anywhere in the world

Pintu is made in Malaysia, but these work wherever you drive:

- **Which country you're in**, with or without signal, from the countries' outlines kept with the
  app (`data/countries/`, `js/world.js`): the world in 10° squares, each with every country's outline
  in it, simplified to about a kilometre from Natural Earth's 1:10m countries (public domain;
  `scripts/countries-data.mjs`). Only the squares a route goes through are fetched, and the phone
  keeps them. A point within about 3 km of a coast counts as that country. Malaysia, Singapore and
  Brunei still come from the copy of their states; the search server is asked only if the outlines
  can't be had.
- **Who to call**, for every country: police, ambulance and fire, or the one number for all, from
  Wikipedia's "List of emergency telephone numbers" (CC BY-SA 4.0; `js/emergency-world.js`) behind
  the ones checked by hand (`js/countries.js`). Shown on the SOS screen, the plan and the welcome.
- **What your fuel is called at the pump** (`js/pump-names.js`): your petrol or diesel by its name
  there, and the one not to put in (Gazole and Gasolio are diesel; Motorin is Turkey's diesel; 軽油
  is Japan's), the EU's circle and square labels (E5/E10 for petrol, B7 for diesel), and that a
  rental car's damage waiver usually doesn't cover the wrong fuel. About 50 countries; where Pintu
  isn't sure of the names, it says nothing.
- **A lower limit ahead** (`js/limit-ahead.js`): where the mapped limit drops by 10 km/h or more
  within the next 15 seconds of driving (250 m to 1 km), a small sign shows it and how far, and if
  you're faster than the new limit it's said once: "Had laju turun ke 60 dalam 300 meter."
- **Animals that cross**: OpenStreetMap's `hazard=animal_crossing` (23,000 of them, points and
  stretches of road), with the animal where it's tagged: camels, deer, moose, cattle, kangaroos.
  Asked for with the traffic lights and bumps; shown and said once like them ("Awas unta melintas
  dalam 200 meter").
- **A long way with no fuel** (`js/fuel-gaps.js`): on a drive of 120 km or more, the fuel stations
  within 1.5 km of the road are asked of OpenStreetMap a stretch at a time. Every 100 km or more with
  none is on the plan ("180 km tanpa stesen selepas Aldrees (di 120 km): isi minyak di situ"), and
  as you reach the last station before one it's said: "Stesen minyak terakhir untuk 180 km:
  Aldrees, dalam 2 kilometer." If any stretch's answer doesn't come, nothing is said, rather than a
  gap that's only a server that didn't answer. It's what's mapped: "no fuel mapped", not "no fuel".
- **Your own country** (Settings, "Negara anda"; Malaysia unless you say): money abroad is shown in
  its currency, clocks against its time, you're welcomed back to it, data saver abroad means outside
  it, and the SOS screen looks for its embassies. Every country's currency is known (`js/fx.js`,
  from ISO 4217). For ringgit, Bank Negara's rate where it publishes one; for every other currency,
  and for anyone whose money isn't the ringgit, Frankfurter's (frankfurter.dev: the European Central
  Bank's and about 100 other central banks' published rates, free and keyless), asked once a day:
  "฿10 = ₺12.76 (Frankfurter, 2026-12-09)".
- **The law on the way** (`js/road-rules.js`): for each country a drive goes into other than yours,
  the usual limits (Wikipedia's "Speed limits by country", only where its table gives a plain
  number or range, behind the ones checked by hand), the alcohol limit (Wikipedia's "Drunk driving
  law by country", where it's stated plainly; Malaysia's 2020 limit read by hand), what must be in
  the car (the AA's European compulsory equipment check, Kwik Fit's list for the hi-vis vest, and
  Turkey's first-aid kit, fire extinguisher and two triangles), and winter tyres in their season
  (the European Consumer Centres' and Continental's lists). Where none say, nothing is shown.
- **Roads you can't pay for at a booth** (`js/tolls-abroad.js`): vignettes in Austria, Switzerland,
  the Czech Republic, Hungary, Slovenia, Slovakia, Bulgaria, Romania and Moldova (Wikipedia,
  "Vignette (road tax)"), and tolls taken electronically, with no booth: Turkey's HGS (no cash or
  card; a sticker from PTT post offices or Şekerbank, which rental cars usually have), Norway's
  AutoPASS, Chile's TAG, Israel's Highway 6, Australia's city motorways, some of Portugal's,
  Ireland's and the US's. With "Elak tol", the way round them.
- **Zones not every car may enter** (`js/zones.js`): low-emission zones mapped in OpenStreetMap
  (`boundary=low_emission_zone`) that the drive goes into, by name, with what France (Crit'Air),
  Germany (Umweltplakette), Britain (the daily charge) and Spain (the environmental label) ask for;
  number-plate days in Jakarta (ganjil-genap, with its hours), São Paulo (rodízio, with its days),
  Mexico City and the pico y placa cities of Colombia, Ecuador, Peru and Costa Rica (said as a rule
  to check, since their days change); and Italy's camera-watched ZTL town centres.
- **Snow and ice on the way**: from the same forecast as the rain (Open-Meteo), snow by its weather
  codes and ice from freezing rain or wet at 0°C or below, when you'd be there; on the plan with
  the country's winter tyre rule, and said 5 km before.
- **Local ways** (`js/local-ways.js`): weekends on Friday and Saturday across much of the Middle
  East and North Africa (Friday alone in Iran and Afghanistan, Friday and Sunday in Brunei), today's
  date in Saudi Arabia's Hijri calendar or Iran's and Afghanistan's Solar Hijri one, and Saudi
  shops closing for 15 to 30 minutes at prayer times. Makkah: only Muslims may enter, with
  checkpoints on the roads in, and in the weeks of Hajj a Hajj permit is needed, which tourist and
  visit visas don't give.
- **Travel advice** (`js/travel-advice.js`): for where you're going, the UK government's (FCDO,
  through the GOV.UK content API; Open Government Licence v3.0), the only one that covers every
  country and allows reuse: how strongly it warns ("elak semua perjalanan ke sebahagian
  kawasannya"), when it was last changed, and a link to read it all.
- **Your embassy** (`js/embassy.js`): abroad, the SOS screen shows your own country's two nearest
  embassies or consulates within 1,000 km, as mapped in OpenStreetMap (`office=diplomatic` with
  `country=MY`), to call or go to; for Malaysians, with Wisma Putra's list of its missions and its
  duty officer's number for after office hours.
- **Official weather warnings** on the way abroad (`js/alerts-world.js`): every national weather
  service in WMO's register that publishes CAP alerts (about 150 of them), gathered each hour by
  `scripts/alerts-data.mjs` (`.github/workflows/alerts-data.yml`) into 10° squares kept on the
  `alerts` branch, one commit replacing the last; moderate severity or worse, still in force, with
  the areas they cover. The United States' are asked of the National Weather Service by place.
  The plan lists those whose area the road goes into, worst first, with until when and who says.
  MET Malaysia's own stay with the rain.
- **Fires**: NASA FIRMS's active fire detections from the last 24 hours (VIIRS on NOAA-20), three or
  more confident ones in a cell of 0.05°, gathered with the warnings; a cell within 5 km of the road
  is listed with them ("Kebakaran dikesan satelit dalam sehari lalu").
- **Earthquakes** (`js/quakes.js`): the European-Mediterranean Seismological Centre's catalogue
  (EMSC, CC BY 4.0, worldwide), asked for the box around the routes: a 5.0 within 150 km of the road
  in the last two days, or a 6.0 within 300 km, is on the plan with how far and how long ago, and
  that roads, bridges and tunnels may be shut.
- **Dust and sand storms** (`js/dust.js`): where they happen (the Arabian Peninsula, the Sahara and
  the Sahel, Iran, Central Asia, northern China, Mongolia, north-west India and Pakistan, inland
  Australia), the dust in the air when you'd be at each point, from Open-Meteo's air quality
  forecast (CAMS): blowing dust from 300 µg/m³, a storm from 1,000, with what to do in one.
- **Unpaved roads**: outside the places where nearly all roads are paved, the routing server's
  trace of the whole route says which stretches are dirt, gravel or worse; 2 km or more is on the
  plan, and that after rain (or with rain forecast) they can turn to mud a small car can't get
  through.
- **A few words** for much of the world (`js/phrases.js`): the same thirteen things (hello, thank
  you, fill it up, where's the toilet, is there halal food, help) in Turkish, Arabic, Russian,
  Spanish, French, German, Italian, Portuguese, Japanese, Korean and Swahili, with how to say them
  where the script isn't Latin, for every country those are spoken in.
- **Names you can read** (`js/romanize.js`): a place named only in Cyrillic, Greek, Korean,
  Japanese kana, Georgian or Armenian is shown with its English name where the map has one, else
  spelt in Latin letters ("Москва" → "Moskva"); Chinese characters are left as they are, since
  there's no one right spelling.
- **Plus Codes and Saudi short addresses** (`js/pluscode.js`): a Plus Code ("8Q7XJMRW+2H", or the
  short "JMRW+2H Riyadh" near where you are) typed or pasted in search goes straight there (Google's
  open-source algorithm, worked out on the phone); a Saudi national short address ("RRRD2929") is
  recognised and said to need Saudi Post's own lookup. Sharing a place adds its Plus Code.
- **Which floor** in a mall, where the map says (`level` or `addr:floor`): "Oriental Kopi @ IOI
  City Mall, Aras 2".
- **Getting a ride** (`js/rides-world.js`): the apps people use in each country (Uber, Bolt,
  Careem, Yandex Go, DiDi, Grab, Gojek, inDrive and the like, about 80 countries), the motorbike
  taxis and minibuses where they're the usual way (boda boda, ojek, dolmuş, matatu, marshrutka),
  and a link that opens Uber with where you're going already filled in.
- **A queue at the pump, or no fuel** (road reports, like the others): said from a station's card,
  shared for an hour and a half (a queue) or six hours (no fuel), and shown on that station's card.
- **What each pump charges** (`js/pump-prices.js`), where the country publishes every station's
  price as it changes and lets a web page ask: France (the government's prix-carburants, through
  data.economie.gouv.fr; a price not changed in a fortnight is left out) and Austria (E-Control's
  Spritpreisrechner). On the station's card and on the list of stations near you: "Gazole €2.125 ·
  SP95-E10 €1.865 (prix-carburants.gouv.fr, ditukar 3 jam lalu)". Elsewhere no price is shown.
- **Bikes and scooters to hire** (`js/bikes.js`; "Basikal" in Berhampiran): docks and bike hire
  from OpenStreetMap, and from every share scheme that publishes GBFS (MobilityData's list of over
  a thousand, from Paris to Dubai to New York; gathered each week by `scripts/gbfs-data.mjs` onto
  the `gbfs` branch, in 10° squares), what's at each dock now: "Basikal: 4 · Basikal elektrik: 2 ·
  Ruang untuk pulang: 11", and the scooters and bikes left in the street within 500 m, with how
  far the nearest one can go. A scheme whose feed a web page may read is asked straight from the
  phone; the others through Pintu's server (`/gbfs`), which only fetches from the sites in that
  list.
- **Free spaces in car parks** (`js/carpark-live.js`): with the car parks by where you're going,
  how many spaces each has now, where that's published openly: Singapore's HDB car parks
  (data.gov.sg, every minute; where each is from HDB's list, turned from Singapore's SVY21 grid by
  `scripts/carparks-data.mjs` each month; Singapore Open Data Licence) and the cities in ParkAPI
  (Basel, Zürich, Dresden, Freiburg, Nürnberg, Magdeburg and others; a city whose count hasn't
  changed in an hour and a half is left out). Istanbul's İSPARK doesn't answer from outside
  Turkey, so it isn't used.

## Directions to your house

In settings, "Arah ke rumah anda": for visitors, from a place they know (a toll plaza, a petrol
station, a mosque): the drive from there to your home, each turn with what's at its corner (see
Landmarks at the turns), how far to the next, which side the house is on, and your own note on the
place, sent by WhatsApp or the share sheet with a map link.

## The road trip diary

`js/diary.js`. Each real drive of 80 km or more is kept as a page (on the phone only, with the trip
summaries, and forgotten with them): the day, where from and to, how far and how long, the states,
the stops made and when, the towns the tour guide told about, the highest point. In settings,
"Diari perjalanan": open one, share it as words, or take it out.

## Toilets and playgrounds

In "Berhampiran" and on the way: "Tandas" (public toilets, from OpenStreetMap's `amenity=toilets`)
and "Taman permainan" (playgrounds, `leisure=playground`), out to 38 km like everything nearby. A toilet
says what's mapped: free or pay to use, wheelchair access, baby changing. Asked for by voice too
("tandas terdekat").

## Sunset spots

`js/sunset.js`. "Matahari terbenam" in "Berhampiran": viewpoints within 40 km and named beaches
within 60 km. A viewpoint mapped as facing west (`direction` between 200° and 340°), or a beach on
a coast that faces the sunset (the Strait of Malacca side of the Peninsula, Langkawi, Sabah's west
coast), comes first; one mapped as facing away is left out. Each says when to leave to be there
20 minutes before the sun goes, and the top says when it goes (worked out on the phone, as for
hikes) and the sky then, from Open-Meteo's cloud cover: clear, partly cloudy or cloudy.

## The climbs on a drive

`js/profile.js`. When a drive goes up and down 150 m or more (Genting, Cameron, Fraser's Hill, the
Karak), the plan draws the height along the way from the route's own heights, with the highest
point, how far in it is, and how much it climbs and drops in all. Walking routes keep the hiking
chart.

## Back roads

"Ikut jalan kampung" under the route options, for a car or a motorbike: the routes are asked again
keeping off highways and expressways where there's another way (Valhalla's `use_highways` set to
0). Slower, often toll-free, through the towns. The route says "Jalan kampung".

## What's in an R&R

`js/rnr.js`. The R&R offered along the way says what's mapped within 350 m of it in OpenStreetMap:
a petrol station (with its brand), food, a surau, toilets, EV chargers, an ATM ("Ada: Petronas,
makanan, surau."). When nothing is mapped, it says so.

## Just dropping someone off

`js/dropoff.js`. For a car or a motorbike going to a named place, the plan asks OpenStreetMap
for the way in for a car: a car park for dropping off and picking up only (`kiss_ride=yes`)
within 400 m, or else the main entrance (`entrance=main`) on the building the place is in (or
is), or within 120 m. When there's one: "Hantar orang sahaja?", and **Pergi ke situ** makes the
drive end there instead of at the middle of the place, much as choosing a car park does. On
arrival, the car isn't remembered there, and no walk to the door is offered. **Batal** undoes it.
Only places with one of these mapped get it.

## Which way out of the station

`js/exits.js`. For a train, LRT, MRT or monorail ride followed by a walk, the station's exits
mapped in OpenStreetMap within 350 m (`railway=subway_entrance` or `train_station_entrance`, with
a letter, a number or a name) are asked for, and the one the walk goes through (within 40 m of
its first 500 m) is named: "Ikut pintu keluar A (Suria KLCC)." If the walk passes none, the one
nearest 300 m along it. It's in the steps, and said with "Bersedia untuk turun" on the train.

## Your location by SMS

On the emergency sheet and the broken-down sheet, **Hantar SMS (tanpa data)** opens the phone's
messages with where you are already written: the words, the coordinates and a map link
(and on the broken-down sheet, the road and the nearest KM marker). An SMS gets through on
signal alone, where WhatsApp needs data. Nothing is sent until you send it.

## The map is wrong here

`js/osmnote.js`. "Peta salah di sini?" on a place's card, "Peta salah dalam perjalanan tadi?"
after a drive, and "Betulkan peta" in settings (where the spot is chosen on the map) leave a note
for OpenStreetMap's volunteer mappers, who make the map Pintu routes on: what's wrong (road
closed, road not there, one-way wrong, place wrong or closed down, a new road missing, or
something else) and what you write, at least 10 letters. It's sent with the
[Notes API](https://wiki.openstreetmap.org/wiki/API_v0.6#Map_Notes_API), without an account, from
the phone itself, with the kind of problem in English too and a line saying it came from Pintu.
Notes are public, with where they were left, so the sheet says not to write names, phone numbers
or home addresses. The note's number comes back, with a link to follow it. If OpenStreetMap turns
a note away (it can stop notes without an account in an area for a while), what it said is shown.

## The sea and the seasons

`js/marine.js`, `js/seasons.js`.

- **Waves on a crossing:** for a ferry on the route, the plan gives the highest waves forecast
  halfway across while you'd be on it; for a crossing to somewhere no road goes (Tioman,
  Perhentian), the highest over the next 12 hours. In the Douglas sea scale's words: smooth
  (under 0.5 m), slight, moderate (from 1.25 m, when seasickness is likely), rough (from 2.5 m,
  with "boats may not sail: check with the operator"), very rough (from 4 m).
- **The monsoon at the islands:** from October to February, a crossing to Perhentian, Redang,
  Lang Tengah, Kapas, Bidong or Tenggol says most resorts there close and few boats sail, so
  to check with the resort first. Terengganu's tourism director, in
  [Malay Mail on 27 September 2024](https://www.malaymail.com/news/malaysia/2024/09/27/as-tourist-arrivals-rise-terengganu-islands-close-resorts-and-hotels-in-preparation-for-northeast-monsoon/151773):
  operators "suspend operations and booking packages from October to February"; the state
  doesn't order it, so some stay open.
- **Tides at a beach:** going to a beach (as the search or the map says it is), whether the tide
  will be coming in or going out when you get there, and its turns over the day, from the
  hourly sea level, each turn worked out between the hours. Open-Meteo says this isn't for
  navigating and is less sure near the coast, and the plan says it's an estimate.
- **Lorries off the roads:** on the days the Ministry of Transport keeps goods vehicles off the
  roads for a festival (enforced by JPJ), the plan for a car or a motorbike says so, with where
  that was announced. They're announced about two weeks before each festival, so each is added
  to `LORRY_BANS` by hand when it is: so far Chinese New Year 2026 (14–15 and 21–22 February) and
  Hari Raya Aidilfitri 2026 (19–20 and 28–29 March), from paultan.org.
- **Breaking the fast on the way:** in Ramadan (from the phone's Islamic calendar), when Maghrib
  comes in during a drive, the plan says "Berbuka 7:24 PTG, semasa perjalanan", about how far
  in that is and how far from the end, and a tap finds somewhere to eat along the way rather
  than a surau. Near Maghrib, the main screen says "Berbuka dalam 14 min", then "Waktu berbuka".
  The balik kampung planner already plans a stop for it on long drives.

## What to take

`js/packing.js`. Going on a hike, or to a beach, the plan has a short list to tick off before
you go, kept for the day: for a hike, water (at least 1.5 litres), snacks, a raincoat, a torch,
shoes with grip, a small first aid kit and your own medicines, a whistle, a charged phone and a
power bank, and a bag to bring your rubbish back; for a beach, sunscreen, a hat and sunglasses,
drinking water, a towel, a change of clothes, a bag for wet clothes and flip-flops. A long drive
home has its own list in the balik kampung planner, and going abroad the papers are on the
border's row.

## The next turn on the lock screen

Settings, **Arah di skrin kunci** (off until switched on; it asks for notifications): while
driving, the next turn is in a silent notification ("Belok kanan: Jalan Tun Razak", "300 m lagi
· sampai 7:10 PTG"), changed as the turn and the distance change (to 50 m under a kilometre,
half a kilometre above), not more than every three seconds, and taken away at the end
(`js/lockturn.js`). In a browser it's the service worker's notification; in the Android app, a
local notification on a quiet channel (`@capacitor/local-notifications`). Nothing is sent
anywhere.

## High contrast

Settings, under the map's look, **Kontras tinggi**: pure black and white for the screens, white
edges on buttons and cards, and the route line half as thick again on the map.

## A passenger

**Saya penumpang** under the route options, in a car: for following a ride someone else is
driving (a Grab, a friend's car). Pintu keeps quiet, says only "Hampir sampai di Suria KLCC:
lebih kurang 4 min lagi" (2 km or 4 minutes before, on a ride of 3 km or more) and the arrival,
with a buzz, and the driving screen says "Mod penumpang". None of it is kept as your drive: no
trip in the monthly summary, no driving report, no break reminders or remarks on the speed, no
crash watch or dashcam, no car remembered where you get out, and nothing said about the back
seat. It's off again for the next destination.

## Spot the state plates

`js/plates.js`. A game for whoever isn't driving: the driving screen in passenger mode has a
button for it, and settings has **Main cari plat negeri**. Sixteen plates, one for each state
and federal territory, by the first letter of a Malaysian number plate (Wikipedia, "Vehicle
registration plates of Malaysia", CC BY-SA): R Perlis, K (and KV for Langkawi) Kedah, P Pulau
Pinang, A Perak, B Selangor, W and now V Kuala Lumpur, F Putrajaya, N Negeri Sembilan, M Melaka,
J Johor, C Pahang, T Terengganu, D Kelantan, S Sabah, Q Sarawak, L Labuan. Tap one when you see
it; what's found is kept for the day.

## Drive or take the ETS

`js/rail.js`. On a drive of 80 km or more (with Pintu's server), the same trip is asked of
Transitous, from KTMB's and Rapid KL's timetables (as published on data.gov.my), leaving about
when you would. When the first trip found is mostly a long-distance train (the ETS or an
Intercity, not the Komuter), the plan shows it door to door: which train, from where and when,
when you'd get there, and how it compares with driving. "Lihat perjalanan tren" shows it; tickets
are KTMB's.

## The last train home

Out in the evening (9 pm to half past midnight), more than 3 km from home, with buses and trains
shown (or last going by bus or train): the trips home arriving by 2:30 am are asked for, and the
one leaving last is on the main screen: "Tren terakhir ke rumah bertolak dari KL Sentral 11:42
PTG." "Tunjuk" shows the way home by train. Asked at most every half hour; OK puts it away for the
night.

## Broken down

`js/breakdown.js`. "Kereta rosak?" on the SOS sheet: where you are in the words a patrol or a tow
truck needs (the road and its number, which way you're heading, the nearest kilometre post mapped
within 1.5 km, the coordinates); on a PLUS road (the North–South Expressway and ELITE, the NKVE,
the Seremban–Port Dickson Highway, the Second Link, the Butterworth–Kulim Expressway and the
Penang Bridge, as plus.com.my lists them), a button to call PLUSLine, 1800 88 0000, free:
PLUSRonda makes small repairs and tows Class 1 vehicles to the nearest toll plaza or R&R (PLUS,
"PLUSRonda"); elsewhere, the roadside emergency phones and 999. Then what to do while you wait,
and the nearest workshops and tyre shops from OpenStreetMap, open now first, with their numbers.

## Search like you talk

`js/voice-search.js` (`understandAsk`). Typed or said, an ask with a kind of place or food in it is
understood: what (a kind of place, or one food by name: nasi lemak, roti canai, kopi, and so on),
where (near you, near a named place, or on the way), open now, halal. "nasi lemak dekat KLCC yang
buka sekarang" is offered at the top of the results as "Cari nasi lemak · dekat KLCC · buka
sekarang": the place is found, and Explore lists the nasi lemak near it (by name, or what
OpenStreetMap says it serves), only those open now, with how many more have no hours known. "On
the way" opens the stops along the route. A name with a kind word in it ("Restoran Rebung", "Nasi
Lemak Wanjo") is searched for as a name.

### AI search, for what the word lists don't follow

When what's typed or said isn't understood that way, and is a sentence rather than a name (three
words or more, or four Chinese characters), Pintu asks its server what it means (`js/ask-ai.js`,
`server/ask.js`): typing, once it pauses for 0.8 seconds; said, straight away. Only the words and
the language are sent, never where you are, your route or your name, and the server keeps
nothing. It answers with a search Pintu runs itself, offered at the top of the results as the
word lists' own would be ("Cari tempat makan halal · dekat anda · buka sekarang"), or the name of a
particular place to search for ("Cari “Hospital Kuala Lumpur”"); said aloud, it's run at
once. "Memahami maksud anda…" shows while it's asked.

The server asks Google's Gemini first, with the voices' key (`GEMINI_API_KEY`): Gemini 3.5
Flash-Lite, then 3.1 Flash-Lite when the first has used its day (each has its own free daily
allowance), told the kinds of place Pintu has and made to answer in that shape. When Gemini can't
(no key, its day used, down), Cloudflare's own Workers AI does, through the Worker's `AI` binding
(`wrangler.toml`), with SEA-LION v4, a model made for the languages of Southeast Asia; its free
plan has 10,000 "neurons" a day, about 25 per ask. What comes back is checked against the kinds
Pintu has, and cut short. Google's free plan may use what's sent to improve its products (its paid
plan doesn't); Cloudflare doesn't train on what's sent to it. Settings → **Carian AI** turns it off.

Checked from GitHub (`/ask?check`, in **Check the server**), five asks in English, Malay, Manglish
and Chinese were each understood by both, Gemini in about 0.8 seconds and SEA-LION in 0.5 to 0.9.

## Pasar malam

In Explore, "Pasar malam": markets from OpenStreetMap within 38 km, tonight's first (from their
opening hours: on at some hour of the evening), then the others with the nights they're on, then
those named "pasar malam" whose nights aren't known; day markets are left out. A row of nights
over the list ("Malam ini", then the next six days) shows which are on another night of the week
instead. On an evening drive, a market on the road while it's on is in the plan: the road may be
slow or part closed.

## Weekend ideas

In Explore, "Hujung minggu": somewhere further out, each kind as far as it's worth driving
(waterfalls and forests 60 km, beaches 90 km, the zoo and theme parks 60 km, viewpoints 40 km,
museums 20 km, well-known parks 25 km), three of each at most, taken in turn so the list isn't all
one thing, with the weekend's forecast where you are; when it's wet both days, indoor places first.

## Shady walks

`js/shade.js`. Walking (not hiking) with the sun 25° up or more, one question to OpenStreetMap for
the ways shown: covered walkways, arcades and passages through buildings, rows of trees, and trees
beside the path. The plan says how much of the way is in shade; another way with a quarter more
shade (150 m at least), no more than a third longer, is offered, and marked "Paling teduh".

## A day out

Each stop in the plan has how long you'll stay ("Singgah sekejap" by default, up to four hours; a
charge takes its own time), and says when you'd get there and leave, and whether it's shut then.
With a stay, "Jadual hari ini" lays out the day: leaving, each stop, getting there, and how long in
all. The arrival times, and "arrive by", take the stays in.

## Unlit and narrow roads

`js/roadways.js`. One question to OpenStreetMap per route, along it, for the roads mapped as unlit
(`lit=no`) and the narrow ones (`narrow=yes`, a width under 4 m, or 3 m one way, one lane both
ways, or a track), matched to the stretches the route goes along (within 12 m, the same way, not
across). Only what's mapped is known, and it says so.

- **Dark roads**: with 2 km or more of unlit road that you'd reach after dark (the sun 4° below the
  horizon there, when you'd get to it), the plan says how much, on which road, from when, and how to
  drive it. Driving after dark, a stretch of 1.5 km or more is said as you come to it.
- **Narrow roads**, in a car: 200 m or more is in the plan with its road; each is shown 300 m before
  and said once.

## Friday prayers

Near Friday prayers, the same question also asks for the mosques within 80 m of the route (not the
surau). Those you'd pass from 25 minutes before Zohor until 75 minutes after it, on a Friday (JAKIM's
time where you are, or, without it, three minutes after the sun is highest), are in the plan, with
when it's quieter; on the road, each is said 400 m before, three at most.

## Landmarks at the turns

`js/corners.js`. As you set off, one question to OpenStreetMap for what's within 45 m of each turn:
a petrol station (by its brand), a mosque, temple or church, a fast-food place with a brand, a
hospital, a police station or a school, best first, on the corner you turn to before the other.
The turn is then said with it: "Dalam 300 meter, belok kanan di Masjid Al-Falah ke Jalan Tun
Razak." A name over 28 letters, or one at the next turn too, isn't used. Settings, "Tanda tempat di
simpang", turns it off.

## Roads to avoid

`js/avoid.js`. In the plan, "Elak jalan di laluan ini" lists the route's named roads; the one you
pick is kept on the phone (six at most) and left out of every drive after: the routing server is
given up to eight points along it, clear of its junctions, to keep off. When there's no way round
(the place you're going is on it), the route goes along it anyway and the plan says so. Tap a kept
road to take it off.

## Fog in the hills

`js/weather.js`. The same forecast as for rain (one request per route) also asks how far you can
see, and looks at the tops of the hills on the way too (from the route's heights: the highest point
of each stretch above 500 m, up to three), as that's where fog sits: Genting, Cameron Highlands,
Bukit Tinggi in the early morning. Where it's under a kilometre, or the forecast says fog, at the
time you'd be there: in the plan with the road, the time, how far you'd see, and what to do (dipped
lights, slower, more room, hazard lights only when stopped); said once, 3 km before.

## Heat

From the same forecast: 35°C or more (where MET Malaysia's first level of heat starts), or feeling
41°C or more, on the way or where you get to, when you'd be there. In the plan, with what to do: in a
car, no children or pets left inside, even for a minute; on a motorbike, water and shade; on a
bicycle, the cooler hours. Hot when you arrive, it's said with the back seat check.

## Car wash weather

`js/wash.js`. From a seven-day forecast where the car was left (or where you are), roughly: a good
day to wash is dry (under 2 mm, or less likely than not) and so is the next, so it stays clean a day
at least. In settings, under the car's care: "Hari baik untuk cuci kereta: hari ini, dan kering
hingga Isnin", or wait for a named day, or rain most days this week. After 5 pm, from tomorrow. On a
morning off (the weekend there, Friday and Saturday in Kedah, Kelantan and Terengganu, or a public
holiday), a good day is on the main screen, once a weekend. With rain checks off, nothing is asked.

## Notes on places

`js/notes.js`. A note of your own on any place you go to ("Kod pagar 1234", "rumah ketiga selepas
surau", which block): written under "Nota untuk tempat ini" in the plan, kept on the phone only, by
where the place is (found again within 40 m, whichever way, it's the same place), up to 200
characters and 300 places. It's shown again in the plan, and on the arrival screen, when it's
wanted.

## Arrived safely, and picking people up

`js/message.js`. Pintu sends nothing itself: it opens WhatsApp with the words written (`wa.me`,
with a Malaysian number turned into +60), and you press send; with no number, the phone's share
sheet; failing that, the words are copied.

- **Dah sampai**: a name and number under "Beritahu bila sampai" in settings; on the arrival screen
  "Beritahu Mak: dah sampai" sends "Dah sampai di Suria KLCC, 9:20 pg." Not after a simulated drive.
- **Picking someone up**: the phone button on a stop takes their number. Driving, between five
  minutes and one minute away (as slowed by traffic), "Hampir sampai di …" offers "Saya 4 minit lagi
  sampai." in one tap, once.

## Simple mode

For parents and grandparents (settings, "Mod mudah"): bigger writing in the plan and on the road,
the extras left out of the plan (meeting halfway, park and ride, worth a stop, along the way, the
train, Touch 'n Go, holidays, notes, phrases) and the 3D, dashcam, HUD and report buttons, and
everything said at 85% of the usual speed. The warnings stay.

## Drive-thrus, and open all night

Two more kinds of stop the map's tiles don't say: **Pandu lalu** (`drive_through=yes`; near you
too, in Explore), from a copy kept with the app, `data/drivethru.json`, rebuilt each Monday from
OpenStreetMap by `scripts/drivethru-data.mjs` (`.github/workflows/drivethru-data.yml`), so it's
found at once (OpenStreetMap is asked only if the copy can't be had, or beyond Malaysia, Singapore and Brunei, which it doesn't cover); and **Buka 24 jam** (petrol stations and places to
eat open 24/7: lit and busy late at night). Every stop or place found with opening hours now says
whether it's open when you'd get there: "Buka 24 jam", "Buka hingga 11:00 mlm", or "Tutup · buka
7:00 pg" (see Open when you get there).

## Holidays by state

`js/holidays.js`, `data/holidays.json`: the public holidays in each state, and the schools' term
breaks, for December 2026 and 2027. The public holidays are the Prime Minister's Department's
schedule for 2027 (Human Resources Online listed it on 25 August 2026), with December 2026 from
ecentral.my's list; the school breaks are the Ministry of Education's academic calendars (group A,
Kedah, Kelantan and Terengganu, a day ahead of the rest). The Islamic holidays and Deepavali can
move a day when announced. Update the file each year.

- **The plan**: when the day you leave is a public holiday where you start, or the day you arrive
  one where you're going, it says which; and when it's a holiday in only one of the two states
  (KL to Shah Alam on the Sultan of Selangor's birthday), that the other is a working day, and that
  the traffic estimates don't know state holidays. In the school holidays there, it says so too.
- **School zones** are quiet on a public holiday in the state you're in, and in its term breaks.
- **Opening hours**: a place's rules for public holidays (`PH off`, `Sa,PH 09:00-13:00`) are used
  on a public holiday in its state (see Open when you get there).

## Worth a stop

`js/sights.js`, `js/sights-data.js`, `data/sights.json`. On a drive of 60 km or more (by car,
motorbike or bicycle), **Cari** under "Berbaloi singgah" finds what's along the way in a copy kept
with the app: every named waterfall, viewpoint, cave and hot spring in Malaysia, Singapore and
Brunei that OpenStreetMap knows, and the better-known attractions, museums, zoos, theme parks,
forts, ruins and other historic places, beaches and places of worship (with a Wikidata or Wikipedia
entry), rebuilt each Monday by `scripts/sights-data.mjs` (`.github/workflows/sights-data.yml`).
So a drive to Perlis is no harder than one to Seremban, and no map server is waited for: asking
them about a whole long drive took longer than they allow, and came back with nothing. Only if the
copy can't be had are the servers asked, 80 km of road at a time (`overpassAlong` in
`js/places.js`), and a stretch that fails is asked once more at the end.

What's kept: anything of those kinds within 4 km of the road, and further off, up to 30 km either
side, only the better known.

Up to 14 near the road and 14 further off, not in the first or last 8 km, spread along the way,
get what they add to the drive: from 15 km back along the route to the place and on to 15 km
further, less the drive between those two points, each facing the way you're going (`detourAsk` in
`js/sights.js`). Timed from one point on a highway and back, the routing server would go on to the
next exit and turn round both ways, so a place a kilometre off could seem most of an hour away.
They're asked of the routing server a few at a time, close together (it won't time two places too
far apart); where it can't say, a guess at 50 km/h on a road 1.4 times as long as the crow flies,
marked "lebih kurang". Then three choices,
each its own places, with how many there are: **Tepi jalan** (under 10 minutes there and back, the
best and nearest first), **10–30 min** and **30 min–1 j** (the best known first). Shopping centres
are left out. The first with any is shown to begin with, and the choice is kept. Each shows up to
eight, spread along the way, in the order you'd reach them, also pinned on the map. Opening one shows the first sentence or two of its
Wikipedia article, when it has one (in the language OpenStreetMap names, asked for then and
credited with a link), and **Singgah di sini** makes it a stop.

Towns known for their food aren't in: there's no open list of them to check one by one.

Beyond Malaysia, Singapore and Brunei (on to Hat Yai, say, or a drive in Thailand or Indonesia),
the kept copy has nothing, so the road there is asked of Photon, the search server, 80 km at a
time, for the same kinds of place within the same box, with their English names (`js/abroad.js`).
Photon ranks places by how much is written about them, so the first dozen of each stretch count as
the better known. Which of the road that is comes from Malaysia's states (`data/states.json`)
and boxes for Singapore and Brunei, with 6 km to spare for coast roads, bridges and the edge of the
border (`js/kept-area.js`). Checked from GitHub (**Check abroad**), Photon found temples,
waterfalls and viewpoints around Hat Yai, Ayutthaya and Bali.

## Park and ride

`js/parkride.js`, `data/parkride.json`. Driving into KL by car or motorbike, to somewhere within a
kilometre of a station, from 10 km or more away, the plan offers leaving the car at an LRT or MRT
Park 'N' Ride on the way. The stations with one are in `data/parkride.json`, checked by hand in
November 2026, each with where it was seen (MRT Corp's page for each car park, myRapid's notice on
the LRT extension stations, Wikipedia for Gombak and Kelana Jaya, Yahoo News's parking guide of 2
November 2026 for the rest), placed where `data/transit.json` has the station. Of those on the way
(no more than 35% further as the crow flies, in the first three quarters of the trip, and 4 km or
more from where you're going), two are offered: the one nearest where you start and the one
furthest along, both nearly on the way.

Nothing more is asked until **Bandingkan** is tapped, as each train asked for is a request to the
journey planner (see By bus, train and on foot). Then: the drive to each station (as slowed by
traffic as the drive all the way is), six minutes to park and reach the platform, and the first
train from there that gets you to the door; quickest first, and how it compares with driving all
the way (quicker, about the same "without finding parking in town", or slower, by how much).
Parking is about RM4.30 to RM5.00 a day by car with the same Touch 'n Go card as for the train, and
RM1.10 by motorbike. Tapping a station makes it where you're driving to; from there, Transit plans
the train.

## Open when you get there

`js/hours.js`. When a route is planned, the place's opening hours are asked of OpenStreetMap (the
`opening_hours` tag): by its OpenStreetMap id when the search gave one, otherwise by its name within
80 m. If it will be shut when you get there (leaving now, or by the arrive-by time), the plan says
so and when it opens again ("Ia buka semula 9:00 pg esok"); if it closes within half an hour of you
getting there, that's said too. "Cari yang buka" asks for others of the same kind within 6 km (a
pharmacy for a pharmacy, any shop for a shop, but never another school, hospital or office), works
out when you'd get to each from where you start (or, more than 140 km away, from the place itself),
and lists up to four open then and for half an hour after, the quickest first.

Only the usual ways of writing hours are read: days, times (with breaks, and past midnight), `off`,
`24/7`, and a later rule for a day replacing an earlier one, so "Mo-Su 10:00-22:00; Fr 14:30-22:00"
is shut on Friday until after Friday prayers. Hours written any other way (months, sunset, "by
appointment") are taken as not known, and nothing is said rather than a guess. Rules for public
holidays are used on a public holiday in the place's state (see Holidays by state). The hours are
as good as OpenStreetMap's, and the plan says where they're from.

## Meeting halfway

Driving or riding to someone more than 20 minutes away, the route screen offers to find a place
to meet in between (`js/halfway.js`): "Berjumpa seseorang di sana? Cari tempat jumpa". Pintu takes
the middle of the way by drive time, not distance (half an hour in town isn't half an hour on the
highway), finds places to eat there (and a little either side if there are few), and asks how long
each of you would really drive to each one (Valhalla's drive-time matrix, from you and from the
other end). The fairest come first: whoever drives longer drives as little as can be, then the
least driving between you. With "Halal only" on, those marked or likely halal come first and those
marked not halal are left out. Each place can be shared (a map link anyone can open) or gone to.
It's offered when the two ends are up to about 280 km apart: the public routing server gives drive
times only between places up to 150 km apart in a straight line.

## Places on the map, and nearby

Choosing a place from search shows it before anything else, as map apps do: the map flies there,
close and tilted in 3D, with its pin above a card saying where it is and how far, a button to go
there and one to share it (a map link with the exact spot, which opens in any maps app). No route
is asked for until you choose to go. Back returns to the results, to look at another; back from
the route plan after going is the main screen.

Tapping a named place on the map does the same: the card, with what it is and how far, and the map
flown to it close up (`_placeTap` in `js/map.js`, words from `js/kinds.js`). Not only shops, sights
and airports: the names of towns, countries, islands, peaks and seas can be tapped too, anywhere in
the world, and are flown to as a whole (a town about zoom 12, a country 5), never further out than
the map already is. Where a place to go and a town's name are both under your finger, the place wins. The chips at the top find places to visit,
food, petrol, EV charging and hotels near you, or near the middle of the map without a position
(`js/nearby.js`). Every category looks out to **38 km** (weekend ideas and sunsets further, as
before), and everything in it is kept and counted. Every source is asked at once and each shown as
it answers: the map's tiles within 2.5 km and Photon by kind in a box 76 km across, in well under a
second; then Overpass, first within the category's own few kilometres (food 3, toilets 3, fuel 6,
hospitals 30...), waited for no longer than 25 seconds, for the nearest quickly; then out to 38 km,
up to 20,000 places, waited for no longer than 90 seconds (one at a time: its servers take two from
a phone at most). What it said is kept for 20 minutes for the same kilometre or so. The list shows
thirty at a time, nearest first, the map's pins for those, and under them "1,234 tempat dalam 38
km" (or how many so far while it's still looking) with "Tunjuk 30 lagi". If the 38 km ask doesn't
answer, the nearest are still shown, said to be only those ("12 tempat berdekatan. Yang lebih jauh,
sehingga 38 km, tak dapat dicari sekarang.") with "Cuba lagi", never counted as all. The same place from two
sources is one, keeping what each knew (its hours, cooking, halal, OpenStreetMap id), looked for
only among the places within about 220 m, so thousands take a moment.

### Places in a mall

A chain has many branches, and search says only "Oriental Kopi" and the nearest road (often a car
park's, "To Car Park"). So a shop, restaurant, clinic, cinema or anything else found inside a mall
is called by it: "Oriental Kopi @ IOI City Mall", with the town and state under it instead of the
road. The same in search, in Nearby's lists, pins and cards, in "Makan apa?" and where we makan,
and in the trip's name once you go. A name that says where already ("Starbucks Sunway Pyramid",
"Oriental Kopi @ Bandar Puteri") is left as it is, and so are the mall itself, its car parks and
anything outside it.

Which mall comes from `data/malls.json` (`js/mall-data.js`): the outline of every mall
OpenStreetMap has as a building or an area (`shop=mall`) in Malaysia, Singapore and Brunei, about
600, kept to within about 2 m, in whole-number steps (about 80 KB, 30 KB as sent). Rebuilt every
Monday by `scripts/malls-data.mjs` (`.github/workflows/malls-data.yml`). A point is in a mall if it's
inside the outline; where one outline is inside another (a wing in a mall), the smaller. The file
is asked for as search or Nearby opens, and a search waits for it no longer than 1.5 seconds the
first time. Malls OpenStreetMap has only as a point, or not at all, can't say what's inside them,
so nothing is added there: no guessed mall is better than a wrong one. Abroad, nothing is added.

### Halal only

Food nearby, and food along the route, have a "Halal only" button, remembered once pressed. Pintu
can't certify anything (JAKIM's logo at the shop is what counts), so it sorts what OpenStreetMap
says about each place (`js/halal.js`):

- **Halal**: marked `diet:halal=yes` or `only`, or "halal" in its name.
- **Likely halal**: a chain whose Malaysian outlets are certified (McDonald's, KFC, Marrybrown,
  Secret Recipe, Tealive and others), or Malay, mamak, nasi kandar, Arab or other Muslim cooking.
- **Not halal**, never shown with the button on: marked `diet:halal=no`, pork in the name or
  cuisine (babi, bak kut teh, char siu, their Chinese characters), a bar or pub, or beer served.
- **No pork, no lard**: says so ("no pork", "pork-free", "tanpa babi", 无猪肉) without saying
  halal, often a Chinese restaurant that doesn't serve pork. Not halal: shown only with "+ Tiada
  babi, tiada lard" pressed as well, after the halal ones, marked as such.
- Nothing known: behind a "show the rest" row at the bottom, as many places aren't tagged.

Pintu can't tell which places JAKIM has certified: its directory isn't open data.

Food nearby always asks Overpass for what OpenStreetMap says about each place (the map's tiles
don't carry it): whether it's halal, its cooking, its hours.

## Food

Explore's "Makan" (`js/food.js`) is for finding somewhere to eat, choosing, and keeping track.

- **How sure it's open**: a dot before each place's line, and on its pin on the map. Green, open
  by its opening hours on the map; red, shut by them; amber or orange, no hours (or hours that
  people there have just said otherwise), but people using Pintu there in the last three hours
  said open, or shut; an empty ring, nothing to go by ("Waktu tak diketahui").
- **Supper**: late at night (ten to five) it's on by itself, and can be turned on or off. The best
  bets first: open by their hours for half an hour more at least, or all night; then those people
  there said were open lately; then the kinds often open late in Malaysia (mamak, nasi kandar, any
  with "24 jam" in the name), said as such, never as open. Known shut is left out.
- **A place's card**: tapping a food place shows its card first (other kinds still go straight to
  the route): how sure it's open, "Dah buka?" (Buka / Tutup), "Nak cuba", "Top makan" once
  stamped, its stamps, and "Pergi ke sini". Places to eat tapped on the map have it too.
- **Dah buka?**: answered by someone within 300 m of the place, it's on the list at once and goes
  to Pintu's server with the place (its OpenStreetMap id, or where it is), open or shut, and a
  random code for the phone, no name or account (`/food/said/add`, kept a day; what's handed out
  is the last three hours, without the codes). One answer a phone a place in half an hour.
- **Makan apa?**: names roll past and stop on one, from the list as it stands (halal, supper and
  all): those not known shut, or only the open ones if there are three or more. Shake the phone for
  a spin, or another. "Pergi ke sini", "Pusing lagi", "Lihat tempat". No rolling with reduced motion.
- **Makan mana? (Bersama)**: a room with the eight nearest places on the list not known shut, on
  Pintu's server (`/food/room/*`), with a six-letter code and a link (`?makan=code`) to send. Each
  friend goes through the places, Nak or Tak nak (buttons, or swipe right or left), and everyone
  sees how many want each, the most wanted first; who chose what isn't handed out, only names
  people gave Pintu. A room goes a day after its last vote; twenty friends at most.
- **Nak cuba**: places kept to try, on the phone, nearest first in their own list; one you say is
  open at, while there, comes off it.
- **Permata (hidden gems)**: Pintu has no ratings, so these are independent places, not chains or
  fast food, with their cooking (or a few other things) on the map, that you haven't stamped,
  nearest first. Said as such, never as "the best".
- **Pasport makan**: a stamp (cop) for each place, once a day: for "Dah buka? Buka" while there,
  or for arriving there with Pintu. 20 points for a first stamp somewhere, 5 for going back, 10 for a
  "Dah buka?" (once a place in six hours); a streak of days in a row with either; twelve badges
  (lencana): first stamp, 10 and 50 places, 5 mamak, 5 kopitiam, 5 times after 11 pm, 3 pasar malam,
  3 states, one abroad, 8 kinds of cooking, 20 "Dah buka?"s, a week in a row. On the phone only.
- **Top makan**: your favourites from the places stamped, in your own order (up, down, out), ten
  at most.
- **Lawan**: each week, two Malaysian dishes or drinks (nasi lemak or roti canai, teh tarik or
  kopi O...), one vote a phone, changed if voted again, with everyone's count once you've voted
  and last week's winner (`/food/lawan`, by ISO week, Malaysia time; kept a year).
- **Tahun makan**: your year in food, as cards like the driving year's: places stamped, new
  ones, the most visited, the cooking had most, the latest supper, the longest run, the states,
  the badges, your Top makan, and a line to share.

## Photos of a place

A place's card shows up to four street photos of it, so you know the entrance or the front before you
get there: people's own photos taken along the road for [Mapillary](https://www.mapillary.com), with
faces and number plates blurred. Each shows the year it was taken, since an old photo may show a shop
that has gone. Tap one to see them large and swipe through; each says when it was taken and by whom,
links to it on Mapillary, and gives the licence (CC BY-SA 4.0). The route plan has a row for them
too, for places chosen another way.

The server asks Mapillary for photos within about 65 m and picks the best few (`server/photos.js`):
close to the place, pointing towards it, recent, and never two from the same spot. Mapillary sees
the place's position, from the server, not who asked; the phone then loads the photos themselves
from Mapillary's servers. They can be switched off in settings, under Place photos. With no key on
the server, the card simply has no photos.

## Haze

On an unhealthy day, the route screen says how bad the air is on the way (`js/haze.js`): the
worst reading near the road, where it starts, and where you're going, with what to do: "Jerebu:
IPU 152 (Tidak sihat) di Shah Alam. Bermula kira-kira 20 min lagi. Di destinasi: IPU 98
(Sederhana). Tutup tingkap dan guna udara dalaman (kitar semula)." On a motorbike, a bicycle or
on foot it says to wear a mask instead. While driving, it's said once a few kilometres before
each place where the air is unhealthy. Nothing is said on a clear or moderate day (DOE's bands:
up to 50 good, 51 to 100 moderate, 101 to 200 unhealthy, 201 to 300 very unhealthy, above 300
hazardous).

The readings are DOE's own, from APIMS, as the user's own Malaysia IPU dashboard publishes them
each hour: a small file of the latest reading at each station, with where the station is. A
station within 15 km of the road counts for it, and the nearest within 30 km for where you're
going. Readings more than three hours old aren't gone by.

## Rain and floods

- **Rain:** the Open-Meteo forecast at each point along the route, at the time you'd get there.
- **Rain falling now:** from weather radar, [RainViewer](https://www.rainviewer.com/)'s picture
  of the last 10 minutes, which in Malaysia comes from MET Malaysia's radars (`js/radar.js`). The
  phone reads the picture's colours at every 500 m of the next 30 km of the route; rain there is
  shown and said ahead of the forecast, as it's what's falling, not what might. On a motorbike the
  warning adds where to put the raincoat on: somewhere safe, not under a flyover. On the main
  screen on a motorbike, a pill says how far the nearest rain is, within 10 km. **Tunjuk radar
  hujan di peta** (in settings and in the weather sheet) lays the radar over the map, kept to the
  newest picture. RainViewer's free tiles are for personal use, credited, past pictures only (no
  forecast) and to zoom 7, about 600 m a pixel; nothing about you is sent, only which tiles.
- **Official warnings:** MET Malaysia's, through data.gov.my, kept if they name a state the route
  passes through. Which states that is comes from the state boundaries kept with the app
  (`js/states.js`), checked every 2 km along the route; if they can't be loaded, from the search
  service at four points instead. Warnings at sea are left out. Continuous rain warnings are the
  ones that come with a flood risk.
- **Rivers and closed roads:** one tap to JPS Public Infobanjir and JKR Bencana. Neither offers
  data a page can read, and the old data.gov.my flood endpoint was reported to have stopped
  updating in 2024, so Pintu doesn't show live river levels itself.

- **Relief centres:** the weather sheet also links to the government portal's check of the
  relief centres (PPS) open now, which JKM keeps. It offers no data a page can read, so Pintu
  doesn't map them itself.

These are forecasts and area warnings, not road conditions, so Pintu never says a road is safe. A
failed check says it failed.


**Somewhere to wait it out, on a motorbike** (`js/shelter.js`). When the radar shows rain falling
on the road within 15 km ahead (and more than 700 m, when it's just "stop somewhere safe"), Pintu
looks for a petrol station along the route (`findAlongRoute`) and the R&Rs it already knows, on
your side of the road and no detour (within 250 m), and offers the last one you can reach 800 m
before the rain: "Berteduh di Petronas Jalan Ampang, 1 km lagi", said aloud too, with **Singgah** to
make it a stop. With none before the rain, the first just inside it; with none at all, where not
to stop: never under a flyover or in an underpass, which blocks the road and has killed riders.
Once for each patch of rain. Stopped there (within 120 m), Pintu watches the radar, with each new
picture, and says when the rain has moved off: none within 3 km and none on the next 5 km of
road. Riding on, or two hours, ends the watch.
## HUD mode

A black screen with the next turn, the distance and your speed, flipped top to bottom. Lay the phone
flat on the dashboard and it reads correctly in the windscreen. It works best at night, on full
brightness. Tap the screen to turn the mirror off, pick a colour (white, green, light blue or yellow)
or leave.

It also shows:

- **Lanes** before a turn or exit, with the lane to be in lit and underlined.
- **A toll plaza ahead**, within 2 km, so there's time to get the Touch 'n Go card ready. Plazas
  come from OpenStreetMap, so only mapped ones are known, and they're only looked for on routes
  with tolls.
- **A break reminder** after two hours at the wheel. Driving time carries on into the next trip
  unless there's been a stop of 15 minutes or more. While driving, a card then points at the next
  R&R on your side of the road (`js/rest-stop.js` prefers an R&R up to 20 km past a lay-by), says
  when you'd reach it, and one tap adds it as a stop.
- **Traffic ahead**, the same as on the driving screen: what it is, how far, and the minutes it adds.

Held upright, there's only room for one of these: a toll plaza first, then traffic, then the break.

## Sharing a location

Search takes Google Maps, Waze, Apple Maps and OpenStreetMap links, whole messages with a link in
them, and coordinates. On Android, once installed, Pintu can also be chosen from the share menu.
Opening `?to=3.15,101.71&name=Rumah` goes straight to a place.

Short links such as `maps.app.goo.gl` only say where they lead when followed, and a web page isn't
allowed to do that, so they go through the small server below. So do full Google Maps links that
name a place by Google's id (`cid=`, `ftid=`, `!1s0x…`) without saying where it is: the server reads
Google's page for the place, preferring the place's own spot to wherever the map was looking. If
Google won't show the page, the link's address still has the place's name to search for.

A message pasted from Google Maps' share button keeps its lines while it's read, so the place's
name on the first line is kept: it names the place, and is searched for if the link can't be
followed at all. Pressing Enter while a link is being opened doesn't search for the link's letters.

A Google page is never trusted for where its map is looking: that's wherever Google thinks the one
asking is, which for this server can be another continent. Only the place's own position counts,
in the link's address or in the page. Google's links also carry its id for the place (`0x…:0x…`,
or a `ChIJ…` place id), whose first part is a cell of Google's grid over the earth with the place
in it, good to about 10 km (`googleArea` in `server/links.js`). A position far from that cell isn't
the place's and is dropped; with none left, the place's name is searched for around that cell
rather than around you.

Google sometimes turns away the address the server reaches it from, which it shares with many
other sites, and answers with its "unusual traffic" page instead of the place. When that happens
the link is followed again from far away, by copies of the hub that Cloudflare places in America
and then Europe (`AWAY` in `server/worker.js`, the following itself in `server/links.js`). If
Google turns those away too, Pintu says so, and searches for the place's name if one came with the
link; it never searches for the code in Google's page address.

To check from a browser what the server makes of a link, open
`https://pintu.ashraviinrajthinagaraj.workers.dev/link?check=` followed by the link: it shows where
the link leads, how long it took and each step on the way. Adding `&from=wnam` (or `weur`) asks
only that far copy.

### Searching on Google Maps

Google Maps knows more shops and stalls than the open map data, so every search also offers
"Cari … di Google Maps". It opens Google Maps (the app, on a phone) with the same words. From
there, Share → Pintu brings the place straight back, or Copy link, and Pintu offers to paste it
when you come back. Pintu doesn't show Google's results itself: Google's terms allow its place
search results only on a Google map, and Pintu's map is OpenStreetMap. The link is Google's
public [Maps URLs](https://developers.google.com/maps/documentation/urls/get-started), which
needs no key and costs nothing.

## Walking to the door

The arrival screen offers walking directions to the destination, and Walk is a mode of its own. On
foot the instructions come closer to each turn, and GPS is allowed to wander more before it counts
as leaving the route.

### Malls

Pintu can't guide you inside a building. GPS is unreliable indoors, and a web page can't use the
Wi-Fi or Bluetooth signals that indoor positioning needs. So for a mall listed in `js/malls.js`, it
opens the mall's own interactive map and shop list, and with the server running it can search the
shop list for a lot number.

## The small server

`server/worker.js` runs on Cloudflare Workers (the free plan is plenty). It resolves short map links,
passes on MET warnings if the browser can't get them directly, passes on this week's pump prices,
reads a mall's shop list, and asks Mapillary for street photos of a place. It only
answers this site, and only ever contacts the sites named in the file.

It's live at `https://pintu.ashraviinrajthinagaraj.workers.dev`, set as `server` in `js/config.js`. To
change it, push to `main`: `.github/workflows/server.yml` deploys it using a repository secret called
`CLOUDFLARE_API_TOKEN` and the settings in `wrangler.toml`, whose `name` must match the Worker's name.
Secrets set in the Cloudflare dashboard stay as they are.

### Traffic key

The TomTom key is a Worker secret called `TOMTOM_API_KEY`: sign up free at
[my.tomtom.com](https://my.tomtom.com) (no card), and copy "My first API key" from API & SDK Keys.
Opening `https://pintu.ashraviinrajthinagaraj.workers.dev/traffic?check=1` in a browser says whether
it works. Without a key, Pintu simply shows no traffic.

### Photos key

Street photos need a free Mapillary key, kept as a Worker secret called `MAPILLARY_TOKEN`. Sign in at
[mapillary.com/dashboard/developers](https://www.mapillary.com/dashboard/developers), choose Register
Application, fill in the app's name and this site's address (read access is all it needs), and copy
its **Client Token** (it starts `MLY|`). Put it in Cloudflare under the Worker's Settings, Variables
and Secrets, as a Secret. Opening `https://pintu.ashraviinrajthinagaraj.workers.dev/photos?check=1` in a
browser says whether it works.

### Human voices

Switched off for now with `humanVoices: false` in `js/config.js`: Google's free allowance ran out within a
single drive. Everything below still works if it's switched back on.

Characters speak through the server's `/speak`, using one of two services:

- [Gemini](https://ai.google.dev/gemini-api/docs/speech-generation): the key is a Worker secret called
  `GEMINI_API_KEY`, made at [AI Studio](https://aistudio.google.com/apikey). No card is needed. Each
  character gets a voice designed with their accent the first time they speak. People report the free
  tier allows about 100 lines a day per model, resetting at midnight Pacific time, and Google may use
  what's sent to improve its products. Its terms require users to be 18 or over.
- [Azure Speech](https://azure.microsoft.com/products/ai-services/ai-speech): the secret is
  `AZURE_SPEECH_KEY`, from a Speech resource on the Free F0 tier in Southeast Asia (or set
  `AZURE_SPEECH_REGION`). It allows 500,000 characters a month but needs a card to sign up.

With both, Gemini goes first and Azure takes over when its allowance runs out.

Without a key, or with no signal, Pintu uses the phone's own voice. A direction never waits long for a
recording (`WAIT_TURN_MS` in `js/voice.js`), and the next ones are fetched early and kept on the phone.

Each character's voices are `ACTORS` (Gemini) and `SPEAKERS` (Azure) in `server/worker.js`. Lines in
`js/cast/` carry delivery marks like `[tease]`, with `…` for a pause. A whole line is one recording, so
it flows naturally, with each part of it directed separately.
Change `SPEECH_VERSION` in both `server/worker.js` and `js/voice.js` if a voice changes, so old
recordings aren't reused.

## The lane view

When the road has lanes mapped, Pintu draws them on the map in 3D: road surface, dividers,
painted arrows, a stop line, and a blue carpet leading into the lane you want.

- Lane arrows at a junction come with the route (Valhalla's `turn_lanes`). These decide the
  recommended lane, and are the only source for spoken lane advice.
- Lane counts come from a separate request for the road ahead (`trace_attributes`). With a
  count but no arrows, a turn uses the matching side: right turns from the right, left
  from the left. That's an estimate for a keep-left country, not mapped data. The first 6 km
  are asked for as soon as a route is shown, so the lanes are there when you set off; then 30
  km at a time, well ahead. A first stretch that doesn't come is tried again after 8 seconds.
- A phone's GPS isn't accurate enough to tell lanes apart. **The car on the map shows the
  lane to be in, not the lane you're in**, and the app says so the first time it appears.
- Kept light enough to stay smooth: while driving in 3D the map is drawn at 1.5 pixels to the
  screen's point rather than 2 (about half the pixels; the phone draws every frame then, at a
  steep angle with much more in view), the lane view looks down at 63° rather than 68° (less
  road running off to the horizon to draw), and a phone that manages fewer than about 45 frames
  a second on most frames for a couple of seconds is given a steady thirty for the rest of the
  drive (`FramePace` in `js/battery.js`) rather than stuttering between. Measured with the real
  map library (`BENCH=1 LANES=1 node tests/e2e/real-map.js`, its smoothness in the lane view),
  that drew about 60% more frames in the same drive.
- The map can be dragged or pinched while driving, in the lane view too; recentre (or 15
  seconds) brings it back to the car. While a finger is on the map, the camera isn't moved for
  following: each such move stops the map's own gesture handling, so a drag never got going.

The other roads around, at a junction ahead, are drawn as roads too while you drive in 3D:
asphalt as wide as their lanes, white edges, dashed lane lines, and a shadow under flyovers.
The map data doesn't say how many lanes most roads have, so it's judged from the kind of road
(an expressway three each way, a main road two, a side road one); only your own road's lanes
are known. They're drawn from close up (zoom 15 and in), under the buildings.

Also while driving: the name of the road you're on sits under the car, and the bottom of the
screen shows when you'll arrive, large and green, with the time and distance left under it.

At the next turn, an arrow is painted on the road along the route: from 30 m before the turn to
24 m after it, shown from 600 m away (`js/turn-arrow.js`). Where the lanes are drawn, the lane to
take carries its own painted arrows instead.

## Satellite map

The button above Settings on the main screen, or Settings → Map look, puts photos from above
under the map's roads and names. They're Maxar's, through TomTom's Map Display API, passed
through Pintu's server (`/tiles/sat/z/x/y.jpg`, anywhere) with the same TomTom
key as the traffic, and kept by the server for a week so the same roads aren't fetched twice.
The map's own buildings and fields are hidden over the photo, which has its own; at night it's
darkened. While driving on it, the roads around are drawn with their lanes even in 2D.

TomTom's free plan has 200,000 map tiles a month and asks for no credit card: past that, the
photos stop until the next month, and the plain map shows instead. A 20 km drive in 3D uses
roughly 300 to 800 tiles, and 10 to 20 MB of mobile data, which is why it's off unless chosen.

The vehicles are general body shapes built in code (`js/car-mesh.js`), not models of any
real car, so there's nothing to download or license.

## Landmarks in 3D

The map's buildings come from OpenStreetMap's outlines and heights, which stop at the
pedestal: the Statue of Liberty was a bare stone block. A few famous statues are drawn on top
in 3D, life size, in place and facing the way the real ones do (`js/landmarks.js`), built in
code from their published measurements (`js/landmark-mesh.js`) like the vehicles:

- The Statue of Liberty, 46 m from her feet to the torch, standing on the pedestal at 47 m,
  in weathered copper with the flame lit gold.
- Lord Murugan at Batu Caves, 42.7 m and gold, beside the foot of the steps with the vel
  in his right hand.

They show with the 3D buildings, rise with them as you zoom in, are hidden behind anything in
front, and are floodlit at night. They're left out on the satellite map, which has its own
picture of the place.

## Car figures

The models in the "my car" panel are starting points, not measurements of anyone's car.

- Petrol use: [WapCar](https://wapcar.my/news/bezza-more-fuelefficient-than-axia-top-5-most-efficient-cars-under-rm-100k-35618)
  for the Axia, City, Vios and Almera. The Myvi is the middle of the real-world estimates on
  [Mudah](https://www.mudah.my/malaysia/cars-for-sale/perodua/myvi/fuel-consumption).
- Electric range: WLTP figures from [paultan.org](https://paultan.org/2026/06/11/2026-proton-emas-7-premium-plus-launched-with-68-39-kwh-battery-115-kw-dc-450-km-wltp-rm119k-otr/)
  and [Motorist](https://www.motorist.my/article/6007/proton-e-mas-5-vs-byd-atto-3-2026-which-ev-should-you-buy-in-malaysia).
  Energy use is battery size divided by that range.

## Opening quickly

`sw.js` keeps every one of the app's own files when a version is installed, and Pintu then opens
from those copies without asking the site. The scripts in `js/` go out as one small file,
`js/app.min.js` (`node scripts/bundle.mjs`, after any change to `js/`; a test fails if it's
forgotten): a phone would otherwise fetch 180-odd files one after another as they import each
other. `js/config.js` and each language in `js/lang/` stay files of their own. A new version is a
new service worker (its `VERSION` changes), which keeps the new files before it takes over; when
it does in the first minute and you're only looking at the map, Pintu opens itself again with
it; otherwise the next time you come back to Pintu and it's on the map with nothing open, so a
route being planned or a drive isn't lost. A phone can keep the app in the background for days
without opening it afresh, and a browser only looks for a new version when a page is opened, so
coming back to Pintu is also when it looks (at most every ten minutes; `watchUpdates` in
`js/app.js`). The data files rebuilt each week (`data/*.json`) come
from the last copy at once, with the site asked behind it for next time. The map library is
asked for in the page's head, alongside the app's files, rather than once they've run, and kept
across versions, as is the map's style. The map opens where you last were, whose tiles the phone
already has, rather than on the whole country first.

Measured in a browser with the real map library, a phone network (150 ms each way) and the CPU
slowed four times, on Christmas 2026: the first visit went from 8.4 seconds to 1.7, and every
opening after it from 3.1 to 1.4 (the door starts to open at 0.6).

An opening screen covers the start: the green sign with its door, and a bar while it loads (in
`index.html`, so it's there from the first paint). Under the name, a greeting for the time of day
("Selamat petang"), or on a festival its own, with a small drawing and the bar in its colour: a
ketupat for Hari Raya, a clay lamp for Deepavali, a lantern for Chinese New Year, a star for
Christmas, the flag's colours on Merdeka and Malaysia Day, and others (`js/splash.js`, from the
public holidays' list, for everyone whichever state it's a holiday in). The first time Pintu
opens after updating itself, the main screen says so, "Dikemas kini ke 0.10.79", with a line on
what's new, until it's tapped or twelve seconds have gone. If it's still opening after a couple of seconds, it says
what it's waiting for: the map, a weak signal, or no connection (when it opens with the saved
map). When the map first shows, or a third of a second after the app is ready whatever the map is
doing, the door swings
open, the map shows through the doorway, and you go through it onto the map (just a fade with
reduced motion). Taps go through to the app at once.

A new version is fetched in the background (the service worker, `sw.js`), and Pintu starts again
in it: at once if it arrives in the first minute after opening, when you come back to the app, or
once it's been left alone on the main screen with nothing open for ten seconds and isn't moving
(never during a trip or with a plan open). "Semak kemas kini", under the version in the settings,
looks for one there and then, and starts in it as soon as it's in.

## No signal

When a trip starts, Pintu quietly fetches the map along the route, three pieces at a time, and
the app's offline store keeps them (`js/offline.js`): zoom 14 within 350 m of the road, 12 within
1.5 km, and 10 within 6 km, at most 900 pieces, nearest first. A long trip is about 5 to 20 MB,
once; pieces already kept cost nothing. It waits a few seconds so the first directions come first,
gives up quietly after a run of failures, skips simulated drives and Data Saver, and can be turned
off in Settings. The offline store keeps up to 4,000 pieces.

### A whole area

For somewhere with no signal that isn't on a planned route (a kampung, an island, a national
park), **Simpan peta kawasan** in Settings saves the map of a whole area (`js/areas.js`). The map
is framed with a dashed box: move and zoom until what's wanted is inside, and it says roughly
how big that is ("Lebih kurang 12 MB"), or that it's too big (over 2,500 pieces, about a state).
**Simpan** then fetches every piece of the base map inside, from zoom 8 to 14 (closer than that,
the map draws from the zoom-14 pieces), four at a time, while Pintu carries on as normal; the
list in Settings shows how far it has got, then each saved area with its size and date, a button
to fetch it again and one to delete it (pieces another saved area still needs are kept). It's
named after the place in the middle, as found by Photon.

Saved areas go into a store of their own (`pintu-areas-1`), not trimmed like the 4,000-piece
route store, and the phone is asked to keep them even when short of room. OpenFreeMap puts the
date of its data in each piece's address and moves it on every week or so, so pieces are kept
under an address without the date, and the service worker (`sw.js`) looks there before going
to the network: a saved area still works months later, though it doesn't change until fetched
again. Routes and traffic still need signal, but search doesn't, quite: when an area has been
saved, the names in its closest pieces (places, towns and streets) are listed once and kept with
them (`js/offline-search.js`), and a search that can't reach the search server looks there
instead: "Tiada isyarat. Daripada peta kawasan yang disimpan:", with each place's kind and the
area it's in. An area saved before this was there is listed the first time it's searched.

### Back to the route with no signal

Off the route where there's no signal for a new one, Pintu says which way the planned route is
and how far (`js/back-to-route.js`): on a chip, "Laluan asal: 300 m ke selatan", and said once,
"Laluan baharu belum dapat. Laluan asal 300 meter di belakang." (behind you, ahead, to your left
or right, from the way you're heading; by the compass when you're standing still). It's the
nearest point of the part not yet driven (or up to 300 m back, for a missed turn), in a straight
line: the phone has the route and where you are, not the roads between. Back on the route, it
says so and carries on; with signal again, a new route comes as usual.

## Lite mode

In Settings, "Mod ringan", for an older phone or slow or costly data, anywhere: the map is drawn
as the battery saver draws it, flat with no 3D car, without the satellite or street photos, with
no tour guide, in the phone's own voice (nothing downloaded to speak), and with traffic and rain
asked a third as often and the map not saved along the route by itself, as Data Saver does
abroad. What it turns off is remembered and put back when it's turned off.

## Losing the route in the city

Among tall buildings and where roads run over and under each other, GPS often puts you beside the
route. If you're still heading the same way (within 25°) and within 120 m of it, Pintu waits 15
seconds rather than 6 before deciding you've left it (`js/guidance.js`).

## Reports

Settings has "Laporkan masalah": it puts together the app version, the phone and browser, screen,
settings, location permission, TomTom use, which route server answered, the last 20 errors the app
hit, and a note, and opens the phone's share sheet (or copies it). Nothing is sent by itself.

The last real drive is kept on the phone (`js/report.js`): every GPS reading, plus events such as
reroutes, quicker ways and leaving the app, replaced by the next drive. It can be attached to a
report as `pintu-drive.txt` (JSON inside, since phones only share text files), so a fault can be replayed exactly. Keeping it can be turned off,
which deletes it.

## Fair use of TomTom

The TomTom allowance is shared by everyone using Pintu. The server allows each connection 40
requests and 400 map tiles a minute (`PER_MINUTE` in `server/tomtom.js`), and uses a Cloudflare
rate limiting binding called `TOMTOM_LIMITER` too if one is set up. Each phone stops asking for the
day after 500 requests (`js/usage.js`), and Settings shows how many it has made today and this
month. TomTom's own dashboard at [my.tomtom.com](https://my.tomtom.com) shows the total. With no
card on the TomTom account, running out costs nothing: TomTom simply stops answering until the
next month, and Pintu carries on without traffic.

## The Android app

`android-app/` wraps Pintu in a small Android app (Capacitor 8), built by
`.github/workflows/android.yml` and put at
[releases/download/android/pintu.apk](https://github.com/ashraviinrajthinagaraj/pintu/releases/download/android/pintu.apk).
It opens the live site, so it updates with every change here; it only needs building again
when `android-app/` changes. What it adds (`js/native.js`): during a drive, location comes from
the app with a notification ("Pintu sedang memandu bersama anda"), so guidance carries on with
the screen off or another app in front; directions are spoken by Android's own voice, because
Android's web view has none; and the screen is kept on while driving. In the app, voice search
and the morning alert aren't available (the web view has neither); the browser version has both.

Signing: the workflow needs a repository secret called `ANDROID_SIGNING_SEED`, any long sentence
that never changes. The key is worked out from it on each build, and the first build keeps the
matching public certificate as `android-app/signing-cert.pem`, so every new app installs over the
last one without losing saved places or settings.

### Android Auto

The app also puts Pintu on a car's own screen through Android Auto (`android-app/car/`, with
Google's Android for Cars App Library). The car's screen shows Pintu's map, drawn by Pintu's own
page in a web view on a display made from the car's screen, with the speed, the limit and the
warnings in the part the car's cards leave clear. Android Auto's own card shows the next turn
(with Pintu's arrow), the one after, how far, and when you'll arrive; its buttons are **Cari**
(search, which Android Auto only lets you type into when parked) and **Tempat** (home, work and
places gone to lately), then **Henti** and **Senyap** during a trip. A place chosen there is
driven to straight away, by the best way. A trip already under way on the phone carries on on
the car's screen. Location comes from the phone's GPS through the app, and the voice is
Android's, on the car's speakers, with music dipping while it speaks. Android Auto is also told
the trip, so the next turn shows when another app is on the car's screen. While the car's screen
has Pintu, the phone's own Pintu says so and keeps quiet (`js/car.js`).

Android Auto only runs a navigation app like this one if Android records it as installed from
the Play Store: its "Unknown sources" setting doesn't cover them. Pintu isn't on the Play Store,
so pintu.apk is installed with [UnknownAuto](https://github.com/GitMag/UnknownAuto) (MIT
licence), which has Android's own installer put it in with that record, through
[Shizuku](https://shizuku.rikka.app/). The copy used is built here from UnknownAuto's own code,
at the version read through before use (`.github/workflows/unknownauto.yml`, run by hand; it
puts unknownauto.apk on the "unknownauto" release). Once Pintu is in, UnknownAuto can go. A new
pintu.apk installed the ordinary way loses the record, so when the Android app itself changes, it
goes in through UnknownAuto again; changes to the page need nothing.

## Moving to a new phone

Settings, **Pindah ke telefon baru**: **Buat kod pindah** locks everything Pintu keeps on the
phone (saved places, settings, vehicles, places gone to, trips, saved hikes, and so on) with a
12-letter code made there, and leaves the locked copy with the hub for 7 days (`js/move.js`).
On the new phone, or in the Play Store's Pintu, entering the code under **Ada kod?** brings it
all in. The hub only ever sees the locked copy and a fingerprint of the code to find it by, never
the code, so it can't open it. What belongs to the old phone alone stays there: its morning and
parking alerts, a trip or hike being shared right now, and maps saved for no signal (save those
again on the new phone). The copy is squeezed (gzip) before it's locked, so a year of trips fits
with room to spare.

**Salinan sandaran** in settings keeps the same things as a file instead (`backupText` in
`js/move.js`): **Simpan ke fail** downloads `pintu-2026-11-27.json` (in the Android app, the
share sheet offers it to Drive or Files), and **Buka fail sandaran** opens one, here or on
another phone. It needs no server, and no code, as it never leaves your hands: so it isn't
locked, and the setting says to keep it somewhere safe. What's in both, the file's wins.

## Limits

- In a browser, guidance stops when the phone locks or another app is on screen, because
  browsers don't give web pages your location then. Pintu says so once a trip, and picks the trip
  back up when you return. The Android app keeps going.
- Map, road names, search, stops and lane data are only as good as OpenStreetMap's.
- Toll prices cover only the few highways with one fixed car fare, and only plazas mapped in
  OpenStreetMap. A fare that changes stays wrong until `js/toll-fares.js` is updated.
- Fuel and range figures are estimates from what you enter. Costs use the official pump price,
  which is what most stations charge, or the price you type in.
- Voice search needs the internet and the phone's speech service.
- A shared trip or a convoy only updates while Pintu is on screen, for the same reason.
- Voice depends on the voices installed on each phone.

## BUDI95

Each real drive keeps the litres it used and which fuel. For a car on BUDI95 RON95, Settings shows
the month's litres against the monthly limit, which is a setting because it has changed (300 L,
then 200 L from April 2026, then 300 L again from September). Typing the real figure for the month
replaces Pintu's estimate, and drives after it are added on top. The plan warns when a trip takes
the month past 80% of the limit, and the monthly summary shows the month so far (`js/budi.js`).

## Looking after the car

Type the odometer reading once, with the next service's reading and the road tax and insurance
dates. The odometer then grows with each car drive Pintu counts (`js/car-care.js`). The main screen
shows a note when the service is within 500 km or past it, and 30, 7 and 1 days before each date
and after it; each is shown once per step, until you save new figures.

## Work trips

On arriving, "Mark as a work trip" marks the drive just ended. The monthly summary counts them,
with a claim at your rate per km if you set one, and downloads the month's list as a CSV file
(date, time, from, to, km, fuel and claim) that Excel and Google Sheets open. "From" is filled in
when a drive starts at your saved home or work.

## Tests

```
node --test tests/*.test.js   # navigation logic, routing and search
node tests/e2e/run.js         # the whole app in a browser, needs Playwright
MAPLIBRE_DIR=/path node tests/e2e/real-map.js   # the same on the real map library
```

`run.js` uses stand-ins for the map library and services. `real-map.js` uses the real
library and real style files from a local folder, with stand-in map data and services.
Neither talks to the real servers.

`tests/live/sights.mjs` does talk to them: "Berbaloi singgah" on a real route (Kuala Lumpur to
Kangar unless given others), each stretch asked of each map server with how long it took and what
came back, then what the plan would show. It's run by hand on GitHub, as **Check worth a stop**
(`.github/workflows/check-sights.yml`). `tests/live/nearby.mjs` does the same for Nearby: for each
kind of place, how long the map's tiles, Photon and each Overpass server took and what each found,
around Seremban and Kuala Lumpur unless given other places (**Check nearby**,
`.github/workflows/check-nearby.yml`). `tests/live/abroad.mjs` and `tests/live/abroad-search.mjs`
check Pintu beyond Malaysia (**Check abroad**, `.github/workflows/check-abroad.yml`): place search
from Kuala Lumpur for cities and shops near and far, Photon's sights and Wikipedia's articles
around Hat Yai, Ayutthaya and Bali, and prayer times from JAKIM and AlAdhan in six cities.

Fonts are [Barlow](https://github.com/jpt/barlow), under the licence in `fonts/OFL.txt`.

Pintu's own code is under the MIT licence (`LICENSE`). The data in `data/`, the fonts and the
services listed above keep their own licences and terms.
