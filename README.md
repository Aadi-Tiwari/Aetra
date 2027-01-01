# Aetra

**See who loses emergency care when a hospital closes.**

Live site: **https://aetra-five.vercel.app**

When a hospital closes, the trip to an emergency room gets longer, and for some patients those minutes matter. Aetra shows which neighborhoods lose the most time, what that can mean for people there who have a heart attack, a stroke or no car, and where opening an emergency center would help the most. Then it prints one page for the public hearing and gives you the words to say there.

Scroll, and the hospital goes dark one window at a time. Then a 3D map shows every street that ended up farther from an emergency room, in red.

![MetroSouth hospital at dusk with its windows lit and an ambulance at the emergency entrance, under the words "See who loses emergency care when a hospital closes"](docs/front.webp)

The films on the front page are illustrations made with AI, and they say so on the page. The numbers and the maps come from public data. [How the films were made](#the-films).

## A closure that really happened

MetroSouth Medical Center in Blue Island, Illinois shut in September 2019. Aetra replays it:

| | |
|---|---|
| People whose closest emergency room was MetroSouth | 68,556 |
| Their average drive, before and after | 9 minutes, then 14 |
| People counted in Blue Island who lost at least 8 minutes each way | 20,311 (all of them) |
| People who lost more than 10 minutes each way | 9,193 |
| Affected households with no car | about 3,500 |
| The average trip without a car (bus, train or walking) on today's timetable, with MetroSouth open and closed | 28 minutes, then 40 |

## What it means for patients

![An ambulance waiting for a freight train, over four counts: 3,200 adults with heart disease, 2,300 who have had a stroke, 1,399 births and 7,000 adults with no reliable ride](docs/patients.webp)

About 3,200 adults in those neighborhoods have heart disease, 2,300 have had a stroke, 6,000 have asthma and 7,000 have no reliable ride (CDC estimates).

- **Heart attack.** [A study of 1.35 million Medicare patients](https://pmc.ncbi.nlm.nih.gov/articles/PMC5297408/) looked at emergency room closures across the country. Where the drive grew by 10 to 30 minutes, 1.6 more patients in every 100 died within 90 days. Where it grew by less than 10, deaths did not go up.
- **Stroke.** MetroSouth was a certified stroke center and treated 297 stroke patients in 2018, according to testimony at the [state hearing](https://hfsrb.illinois.gov/project.metrosouth-medical-center--blue-island--e-024-19.html).
- **Birth.** 1,399 babies were born there in 2017. Roseland Community Hospital, now the closest emergency room for 37,443 of the affected people, [closed its own maternity ward](https://news.wttw.com/node/55353) on October 31, 2026, [with no date to reopen](https://hfsrb.illinois.gov/content/dam/soi/en/web/hfsrb/projects/temporary-suspension/2026/roseland-community-hospital/2026-10-02%20Roseland%20Community%20Hospital%20Suspension%20Notification.pdf).
- **No car.** At the same state hearing, someone from the hospital's medical records office talked about people who had walked five or six blocks to get there because they had no other transportation. "They have no way to get to hospitals, even if they are only seven miles away." The state's staff report on the closure lists miles and drive minutes to eight other hospitals, and the word "bus" is not in it.

[A California study](https://pmc.ncbi.nlm.nih.gov/articles/PMC4096136/) found no clear change in deaths where most trips grew by less than a mile. Aetra does not predict deaths or give medical advice. In an emergency, call 911.

## What would fix it

Fifteen health centers within about 5 miles of MetroSouth are open today. Aetra puts an emergency center in each of the five that would bring back the most time. It counts who still loses 10 minutes or more, the point from which the national study found more deaths.

![An emergency center at Beloved Community Family Wellness: 0 people would lose 10 minutes or more, down from 9,193](docs/fix.webp)

| Emergency center at | People still losing 10 minutes or more | Lost time that comes back |
|---|---|---|
| None (today) | 9,193 | 0% |
| Beloved Community Family Wellness | 0 | 93% |
| ACCESS Blue Island Family Health Center | 0 | 86% |
| Christian Community Health Center | 0 | 33% |
| LCHC at Olive Branch Mission, Pullman | 0 | 31% |
| South Suburban Homeless Outreach Center | 9,193 | 12% |

None of the five is an emergency room today. Opening one takes money, staff and a change in state law, because Illinois licenses standalone emergency centers only if they had a permit by January 1, 2015, with [a few exceptions](https://www.ilga.gov/Documents/legislation/ilcs/documents/021000500K32.5.htm) that a health center does not meet. It would not replace a full hospital.

## It happened again in March 2026

West Suburban Medical Center in Oak Park [stopped taking emergency patients on March 25, 2026](https://www.oakpark.com/2026/03/25/west-suburban-medical-center-closes-patient-care-amid-payroll-crisis/). It was the closest emergency room for 75,430 people. Their average drive only grows from 4.0 to 6.4 minutes on empty roads, but Loretto Hospital becomes the closest for 51,464 of them. About 3,500 adults there have heart disease and 9,400 have no reliable ride.

This one is not settled. The closure is called temporary, and Illinois [limits that to one year](https://ilga.gov/ftp/JCAR/AdminCode/077/077011300B02400R.html) unless its board allows more. By late March 2027 the owner has to [reopen, ask for more time or close it for good](https://abc7chicago.com/post/oak-park-west-suburban-medical-center-leaders-outline-plans-future-hospital-abruptly-closed-last-week/18820997/).

In December 2026 the company managing it said it [could not reopen in its current state](https://www.oakpark.com/2026/12/26/insight-health-says-west-sub-cannot-be-reopened-in-its-current-state/). [Its hearing page](https://aetra-five.vercel.app/try.html#west) is ready to print.

## What you can do on the site

On the front page you can:

- scroll, or press a button, to close MetroSouth and open it again
- see what longer trips mean for four kinds of patients
- pick a red street and race the two drives from a home near it, before and after, and see the trip by bus
- open an emergency center at five real health centers and see who still loses 10 minutes or more
- compare the state's eight drive times with usual traffic, and see how our own times were tested
- read the three steps to a public hearing, next to the page to bring

The [second page](https://aetra-five.vercel.app/try.html) asks what would happen if your hospital closed. Pick one of 66 hospitals on maps of Chicago's South Side, San Francisco, Houston, Fresno and New York City, close it, and the streets that end up farther from an emergency room turn red.

![St. Joseph Medical Center in Houston closed: 331,940 people lose their closest emergency room, and their average drive goes from 7 to 10 minutes](docs/tool.webp)

Every one of those hospitals has a page to print for a hearing, with room for your own sentence, and a short talk made from the same numbers that you can copy.

Click your own street on the map first, and your own drive goes on the page and into the talk. One street in Blue Island, for example, went from 5 minutes to 17. Neighbors who each pick their street bring different facts to the same hearing. The street you pick stays in your browser and is not saved.

The page looks like this:

<img src="docs/hearing-page.webp" alt="One-page hearing sheet for MetroSouth" width="420" />

## Who it is for

People who have to speak at a hearing with a few minutes and no staff: residents, nurses, fire chiefs, city councils. In Illinois the public can ask for a hearing when a hospital applies to close.

The state board posts a notice on its website. Find the hospital in its [project search](https://hfsrb.illinois.gov/project/project-search.html) and open the Completeness Letter, which has the notice in it. The same notice can also be under [Public Hearing Notices](https://hfsrb.illinois.gov/rules/public-hearing-notices.html), [Events Calendar](https://hfsrb.illinois.gov/events.html) or [Announcements](https://hfsrb.illinois.gov/announcements.html). From January 1, 2027, it also goes up at the local government's office and on its website, [instead of in a newspaper](https://www.ilga.gov/Documents/legislation/ilcs/documents/002039600K8.7.htm). That notice is the moment to send people the page.

The site gives the steps under Illinois' rules, checked on January 1, 2027:

1. **Ask for a hearing.** One written request from one person [is enough](https://ilga.gov/ftp/JCAR/AdminCode/077/077011300I09300R.html), and you can send it as soon as the hospital applies. It has to arrive by [the date in the notice](https://ilga.gov/ftp/JCAR/AdminCode/077/077011300I09200R.html), which may be only about two weeks away.
2. **Send the page.** It has to be signed, with a name and address, and arrive at least 20 days before the board meets. [Email and fax are not accepted](https://ilga.gov/ftp/JCAR/AdminCode/077/077011300I09500R.html).
3. **Say it out loud.** The date and place are [posted at least 10 business days before](https://www.ilga.gov/Documents/legislation/ilcs/documents/002039600K6.2.htm). The [hearing officer decides](https://ilga.gov/ftp/JCAR/AdminCode/077/077011300I09400R.html) how long each person can speak. At MetroSouth's hearing it was three minutes, and the talk takes about one.

Other states have their own rules, so for the other four cities the site says to ask the state health department first.

## Run it

You need [Node 22.18 or newer](https://nodejs.org). The map files are in this repo, so there are no keys, accounts or servers to set up.

```sh
cd web
npm install
npm run dev
```

Open http://localhost:5190 for the front page. The tool for closing other hospitals is at `/try.html`.

If your computer is set to reduce motion, the films are still pictures and the camera cuts from place to place instead of flying. Add `?motion=full` to see it all move. A browser that cannot draw 3D gets pictures of the maps, with the same words and controls, except picking your own street.

## How it works

1. **Drive times.** Census street data gives the drive from every street corner to its four nearest emergency hospitals. Because the next three are already stored, the browser works out a closure by itself, and the answer is exact.
2. **Usual traffic.** Empty-road times are too short. In Chicago they are adjusted with two weeks of public rideshare trips: 2.8 minutes, plus 1.13 times the empty-road time.
3. **People.** 2020 Census counts, placed at the population center of each census tract.
4. **The 3D city.** 170,000 building shapes, 67,450 street pieces, water, terrain and trees, all from open data and drawn with three.js. The ground and most roofs are aerial photos, sharpest around each hospital on the maps, where you can zoom in until you see single cars and lane lines. The open data takes some building heights from the trees above them, so in Chicago and Houston they are checked against public laser scans. The graphics card draws walls, doors and windows from photos of brick, boards and concrete, and works out the street colors too, so a closure shows up right away.
5. **The hospital.** MetroSouth and its ambulance are modeled with Python scripts in Blender. The hospital follows its real outline and [seven floors](https://www.loopnet.com/Listing/2310-York-St-Blue-Island-IL/33151784). Its walls, windows and signs are drawn in.
6. **The 686 homes.** Each one stands for 100 people. Homes are picked at random by population, and both cars follow the real shortest routes in usual traffic.
7. **Bus and train.** For each of the 686 homes, a script searches the CTA, Pace and Metra timetables for one weekday, January 12, 2027. It takes the fastest trip for every five minutes from 8 am to 8 pm, walking and waiting included, and keeps the middle one. Where walking the whole way is faster, it counts the walk. Ten homes have no stop within a 13-minute walk, so they have no time.

The site is TypeScript and React, built with Vite. The scroll position plays the films and moves the camera over the map, and GSAP moves everything a click sets off.

| Folder | What is in it |
|---|---|
| `web/` | The site and the packed map files |
| `web/src/world/` | The 3D city: buildings, streets, light, cars and the hospital |
| `web/src/front/` | The front page. `Film.tsx` plays the films, `shots.ts` lists the camera positions and `Show.ts` moves between them |
| `web/src/tool/` | The tool for closing hospitals in five cities |
| `web/src/shared/model.ts` | Works out the people and minutes for a closure |
| `web/scripts/` | A browser test that walks the whole site, and the script that renders the still pictures |
| `models/` | The Blender scripts for the hospital and the vehicles |
| `pipeline/` | Scripts that turn the open data into map files |
| `backend/` | Street network, drive times and the rideshare check |

## The films

The four films on the front page were made with open models. None of them is real footage, and nobody is shown in them.

- **The hospital closing and opening.** A picture of our own 3D model of MetroSouth was turned into a realistic one with Z-Image. LTX-2.5 filmed the ambulance. A script then switches the windows off one by one, and on again at sunrise.
- **The ambulance at the train.** Made from a written description. It is not a real crossing.
- **The empty hearing room.** Made from a written description. It is not a real room.

## How it was checked

- **Real trips.** On two later weeks the adjustment had not seen (26,194 trips, 1,919 routes), it was off by 1.9 minutes on average and within 3 minutes on 80% of routes. Results: [`backend/ride_check.json`](backend/ride_check.json).
- **The state's report.** The 2019 staff report lists drive times to eight hospitals. Aetra's empty-road times differ by 2.2 minutes on average. With usual traffic, all eight drives are longer than the report says.
- **What happened next.** By drive time alone, 92% of the affected people would go to Roseland, Ingalls or Little Company of Mary. A month after the closure, the [Daily Southtown](https://www.chicagotribune.com/2019/10/25/as-emergency-workers-grapple-with-metrosouth-closure-blue-island-officials-eye-redevelopment-potential/) called the same three the Blue Island fire department's "go-to hospitals". The fire chief told the paper that ambulance trips took longer, "but nothing too out of the ordinary".
- **Your own street.** The browser test works out the minutes for a picked street again, straight from the map files, and compares them with what the page says.
- **Bus trips.** A second search, written another way and not in this repo, starts at each home, while the first one starts at the hospitals. Both give the same times for all 686 homes.

```sh
cd web
npm test
```

`web/scripts/walk.mjs` goes through the built site in Edge like a visitor, on desktop and phone sizes, with full and reduced motion, without 3D support, and as a printed page.

## What it can't tell you

- How many people will die. The two studies above cover many hospitals at once, and neither one looked at Blue Island by itself.
- How long the bus took in 2019. That timetable is no longer posted, so bus and train times are for January 2027.
- How fast an ambulance goes. Sirens and freight trains are not in the model.
- Whether the next hospital has room.
- Usual traffic outside Chicago. The other four cities show empty-road times.
- Every emergency room. Hospitals that take only children, or only one kind of emergency, are left out. In Houston only general hospitals with at least 40 beds count, because Texas has many small private emergency rooms. Near Chicago, one small private hospital in Hammond, Indiana is left out because it takes no Medicare or Medicaid. Veterans' hospitals are left out too, because they mainly treat veterans.
- The people in the next county. Each map counts the people of one county, or of New York City. Where a hospital in the next county could be the closest one, it is included with the streets to it, but the people who live there are not counted.
- Governors Island in New York. No road leads there, so its 5 residents are not counted.

## Rebuild the map files

You only need this to change the data. It downloads about 2 GB of map data, takes about 40 minutes and needs [uv](https://docs.astral.sh/uv/). The photo service can send a newer picture, or one in the wrong colors, so look at the map afterwards. Run from `backend/`:

```sh
uv run --group geo python prepare.py
uv run --group geo python ride_check.py
uv run --group geo python ../pipeline/geocode.py
uv run --group geo python ../pipeline/state_lists.py
uv run --group geo python ../pipeline/buildings.py
uv run --group geo --with pillow python ../pipeline/layers.py
uv run --group geo --with "laspy[lazrs]" python ../pipeline/roofs.py
uv run --group geo python ../pipeline/records.py chicago
uv run --group geo python ../pipeline/records.py nyc
uv run --group geo python ../pipeline/records.py sf
uv run --group geo --with pillow python ../pipeline/build.py
uv run --group geo python ../pipeline/health.py
uv run --group geo --with pillow python ../pipeline/west_suburban.py
uv run --group geo python ../pipeline/trip_chart.py
uv run --group geo --with pillow python ../pipeline/cars.py
uv run --group geo python ../pipeline/buses.py
uv run --with pillow python ../pipeline/surfaces.py
uv run --with pillow python ../pipeline/photo.py
uv run --no-project --with ultralytics --with scipy python ../pipeline/parked.py
uv run --with pillow python ../pipeline/photo.py chicago
```

To rebuild the 3D models you need Python 3.13 and Blender's Python module (`pip install bpy==5.3.1`). Run from `models/`:

```sh
python build.py
node pack.mjs
```

## Data and credits

| Data | Source |
|---|---|
| MetroSouth closure file, drive-time table, hearing transcript | [Illinois Health Facilities and Services Review Board, E-024-19](https://hfsrb.illinois.gov/project.metrosouth-medical-center--blue-island--e-024-19.html) |
| Streets, town names, people, car ownership | US Census Bureau: TIGER/Line 2025, 2020 Census, American Community Survey 2020 to 2024 |
| Rideshare trips, January and February 2026 | [City of Chicago](https://data.cityofchicago.org/d/6dvr-xwnh) |
| Hospitals | Medicare hospital list (November 2026), and the state lists of [California](https://data.chhs.ca.gov/dataset/licensed-healthcare-facility-listing), [Illinois](https://hfsrb.illinois.gov/inventories-data.html), [Indiana](https://www.in.gov/health/reports/QAMIS/hosdir/county_lake.htm), [New Jersey](https://healthapps.nj.gov/facilities/acSearch.aspx), [New York](https://health.data.ny.gov/d/vn5v-hh5r) and [Texas](https://www.hhs.texas.gov/providers/health-care-facilities-regulation/hospitals-general-hospitals) |
| Health centers and insurance | [HRSA](https://data.hrsa.gov/), [CDC PLACES](https://www.cdc.gov/places/) |
| Heart disease, stroke, asthma and rides | [CDC PLACES, census tracts, 2025 release](https://data.cdc.gov/d/cwsq-ngmh) |
| Bus and train timetables, December 2026 | [CTA](https://www.transitchicago.com/developers/gtfs/), [Pace](https://www.pacebus.com/gtfs) and [Metra](https://metra.com/developers) |
| Buildings, water, place names | [Overture Maps Foundation](https://docs.overturemaps.org/attribution/), © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), Open Database License |
| Terrain | Mapzen terrain tiles |
| Aerial photos of the ground and roofs, tree positions | USDA and USGS, [The National Map](https://apps.nationalmap.gov/) (public domain) |
| The aerial photo around MetroSouth | © Cook County, Illinois, [2025 aerial imagery](https://gis.cookcountyil.gov/imagery/rest/services/CookOrtho2025/ImageServer) |
| Laser scans for building heights | USGS [3D Elevation Program](https://registry.opendata.aws/usgs-lidar/) (public domain) |
| Wall material, use and year of each building | Cook County Assessor: [homes](https://datacatalog.cookcountyil.gov/d/x54s-btds) and [parcels](https://datacatalog.cookcountyil.gov/d/pabr-t5kh). Use and year only: [New York City PLUTO](https://data.cityofnewyork.us/d/64uk-42ks). Use, year, and brick or concrete walls: [San Francisco property tax rolls](https://data.sf.gov/d/wv5m-vpq2) |
| Close-up brick, boards, stone, metal, plaster, concrete, asphalt, grass and roofing, and the sky | [Poly Haven](https://polyhaven.com/license) (CC0) |
| Fonts | Mona Sans on the site and Overpass on the hospital signs, SIL Open Font License |

Around Chicago, county records say whether a home is brick, wood or stucco. In Chicago, New York and San Francisco records also say what most buildings are used for and when they were built, and that decides the kind of windows. Open data has no pictures of walls from the street, so colors, doors, windows and shop signs in the 3D map are drawn in. Apart from most homes around Chicago and some buildings in San Francisco, the material is a guess too.

The packed map files contain OpenStreetMap and Overture data, so the Open Database License applies to them.
