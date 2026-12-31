# Aetra

**See who loses when a hospital closes.**

Live site: **https://aetra-five.vercel.app**

Aetra is a 3D map of the streets around a hospital. Close the hospital and its lights go out, night falls, and every street that ends up farther from an emergency room turns red. Aetra counts the people, shows where they would have to go, and prints one page to bring to the public hearing.

![MetroSouth hospital in a 3D model of Blue Island, with a round button to hold until it closes](docs/front.webp)

## A closure that really happened

MetroSouth Medical Center in Blue Island, Illinois shut in September 2019. Aetra replays it:

| | |
|---|---|
| People whose closest emergency room was MetroSouth | 68,556 |
| Their average drive, before and after | 9 minutes, then 14 |
| People in Blue Island who lost at least 8 minutes each way | 20,311 (all of them) |
| Affected households with no car | about 3,500 |

The site also has maps of San Francisco, Houston, Fresno and New York City, where you can close up to three hospitals at once.

The front page is one 3D city that you move through by scrolling. Along the way you can:

- hold a button to close the hospital
- pick any street and race its two drives, before and after
- drag a clock and watch 686 cars, one for every 100 people, look for an emergency room
- guess a drive time from the state's report, then check it
- open an emergency center at five real health centers and see how much time comes back
- type a sentence and watch it land on the page for the hearing

![The same streets at night after the hospital closed, in red](docs/metrosouth.webp)

The printed page looks like this:

<img src="docs/hearing-page.webp" alt="One-page hearing sheet for MetroSouth" width="420" />

## Who it is for

People who have to speak at a hearing with a few minutes and no staff: residents, nurses, fire chiefs, city councils. In Illinois the public can ask for a hearing when a hospital applies to close, and the state posts the application online. That notice is the moment to send them the page.

## Run it

You need [Node 22 or newer](https://nodejs.org). The map files are in this repo, so there are no keys, accounts or servers to set up.

```sh
cd web
npm install
npm run dev
```

Open http://localhost:5190 for the front page. The tool for closing other hospitals is at `/try.html`. If your computer is set to reduce motion, the camera cuts from place to place instead of flying. Add `?motion=full` to see it move. A browser that can't draw 3D gets still pictures and the same words and controls.

## How it works

1. **Drive times.** Census street data gives the drive from every street corner to its four nearest emergency hospitals. Because the next three are already stored, the browser can close up to three and still show the exact answer.
2. **Usual traffic.** Empty-road times are too short. In Chicago they are adjusted with two weeks of public rideshare trips: 2.8 minutes, plus 1.13 times the empty-road time.
3. **People.** 2020 Census counts, placed at the population center of each census tract.
4. **The 3D city.** 170,000 building shapes, 67,450 street pieces, water, terrain and trees, all from open data and drawn with three.js. The ground and roofs are aerial photos, sharpest around each of the 64 hospitals, where you can zoom in until you see single cars and lane lines. The open data takes some building heights from the trees above them, so in Chicago and Houston they are checked against public laser scans. Walls, doors and windows are drawn by the graphics card from photos of brick, boards and concrete. Street colors are worked out there too, so a closure shows up right away.
5. **The hospital.** MetroSouth, its ambulance and the cars are modeled with Python scripts in Blender. The hospital follows its real outline and [seven floors](https://www.loopnet.com/Listing/2310-York-St-Blue-Island-IL/33151784). Its walls, windows and signs are drawn in. The 2,722 parked cars stand where a 2025 aerial photo shows them. The hospital's own lots are nearly empty in that photo, taken more than five years after it closed.
6. **The 686 cars.** Each one stands for 100 people. Homes are picked at random by population, and every car follows its real shortest route in usual traffic.

The site is TypeScript and React, built with Vite. The scroll position sets the camera, the light and the streets, and GSAP moves everything a click sets off.

| Folder | What is in it |
|---|---|
| `web/` | The site and the packed map files |
| `web/src/world/` | The 3D city: buildings, streets, light, cars and the hospital |
| `web/src/front/` | The front page. `shots.ts` lists every camera position, `Show.ts` moves between them |
| `web/src/tool/` | The tool for closing hospitals in five cities |
| `web/src/shared/model.ts` | Works out the people and minutes for a closure |
| `web/scripts/` | A browser test that walks the whole site, and the script that renders the still pictures |
| `models/` | The Blender scripts for the hospital, the ambulance and the cars |
| `pipeline/` | Scripts that turn the open data into map files |
| `backend/` | Street network, drive times and the rideshare check |

## How it was checked

- **Real trips.** On two later weeks the adjustment had not seen (26,194 trips, 1,919 routes), it was off by 1.9 minutes on average and within 3 minutes on 80% of routes. Results: [`backend/ride_check.json`](backend/ride_check.json).
- **The state's report.** The 2019 staff report lists drive times to eight hospitals. Aetra's empty-road times differ by 2.2 minutes on average. With usual traffic, all eight drives are longer than the report says.
- **What happened next.** By drive time alone, 92% of the affected people would go to Roseland, Ingalls or Little Company of Mary. A month after the closure, Blue Island's fire chief [named the same three](https://www.pressreader.com/usa/daily-southtown-sunday/20191027/281827170555241).

```sh
cd web
npm test
```

`web/scripts/walk.mjs` opens the built site in Edge and uses every control on both pages, on desktop and phone sizes, with full and reduced motion, without 3D support, and as a printed page.

## What it can't tell you

- How many people will die. [The best study we found](https://www.nber.org/papers/w22861) ties higher heart attack deaths to drives that grow by 30 minutes or more. Blue Island's grew by about 10.
- How fast an ambulance goes. Sirens and freight trains are not in the model.
- Whether the next hospital has room.
- Usual traffic outside Chicago. The other four cities show empty-road times.
- Every emergency room. Chicago leaves out some hospitals across the Indiana line. Houston counts full-service general hospitals, not the many small standalone emergency rooms in Texas.

## Rebuild the map files

You only need this to change the data. It downloads about 2 GB and needs [uv](https://docs.astral.sh/uv/). Run from `backend/`:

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
uv run --group geo python ../pipeline/trip_chart.py
uv run --with pyshp --with pillow python ../pipeline/cars.py
uv run --with pillow python ../pipeline/surfaces.py
uv run --with pillow python ../pipeline/photo.py
uv run --no-project --with ultralytics --with scipy python ../pipeline/parked.py
uv run --with pillow python ../pipeline/photo.py chicago
```

To rebuild the 3D models you need Blender's Python module (`pip install bpy==5.3.1`). Run from `models/`:

```sh
python build.py
node pack.mjs
```

## Data and credits

| Data | Source |
|---|---|
| MetroSouth closure file, drive-time table, hearing transcript | [Illinois Health Facilities and Services Review Board, E-024-19](https://hfsrb.illinois.gov/project.metrosouth-medical-center--blue-island--e-024-19.html) |
| Streets, people, car ownership | US Census Bureau: TIGER/Line 2025, 2020 Census, American Community Survey 2020 to 2024 |
| The vote, and the order to stay open | [Chicago Sun-Times, October 22, 2019](https://chicago.suntimes.com/business/2019/10/22/20926803/metrosouth-medical-center-close-quorum-health-blue-island-chicago) |
| Rideshare trips, January and February 2026 | [City of Chicago](https://data.cityofchicago.org/d/6dvr-xwnh) |
| Hospitals | Medicare hospital list (November 2026), [New York](https://health.data.ny.gov/d/vn5v-hh5r), [California](https://data.chhs.ca.gov/dataset/licensed-healthcare-facility-listing) and [Texas](https://www.dshs.texas.gov/dshs-ems-trauma-systems/trauma-system-development/texas-trauma-facilities) state lists |
| Health centers and insurance | [HRSA](https://data.hrsa.gov/), [CDC PLACES](https://www.cdc.gov/places/) |
| Buildings, water, place names | [Overture Maps Foundation](https://docs.overturemaps.org/attribution/), © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), Open Database License |
| Terrain | Mapzen terrain tiles |
| Aerial photos of the ground and roofs, tree positions | USDA and USGS, [The National Map](https://apps.nationalmap.gov/) (public domain) |
| The aerial photo around MetroSouth, parked cars | © Cook County, Illinois, [2025 aerial imagery](https://gis.cookcountyil.gov/imagery/rest/services/CookOrtho2025/ImageServer) |
| Laser scans for building heights | USGS [3D Elevation Program](https://registry.opendata.aws/usgs-lidar/) (public domain) |
| Wall material, use and year of each building | Cook County Assessor: [homes](https://datacatalog.cookcountyil.gov/d/x54s-btds) and [parcels](https://datacatalog.cookcountyil.gov/d/pabr-t5kh). Use and year only: [New York City PLUTO](https://data.cityofnewyork.us/d/64uk-42ks), [San Francisco property tax rolls](https://data.sf.gov/d/wv5m-vpq2) |
| Close-up brick, boards, stone, metal, plaster, concrete, asphalt, grass and roofing, and the sky | [Poly Haven](https://polyhaven.com/license) (CC0) |
| Fonts | Mona Sans on the site and Overpass on the hospital signs, SIL Open Font License |

Around Chicago, county records say whether a home is brick, wood or stucco. In Chicago, New York and San Francisco records also say what most buildings are used for and when they were built, and that decides the kind of windows. Open data has no pictures of walls from the street, so colors, doors, windows and shop signs in the 3D map are drawn in. In Houston and Fresno the material is a guess too. The packed map files contain OpenStreetMap and Overture data, so the Open Database License applies to them.
