# Cool change

A browser game about being a weather forecaster in Australia in the 1980s. Pick a city, read the reports, issue a forecast and find out which real day it was.

Play it: https://whitmatt-create.github.io/cool-change/

Plain HTML, CSS and JavaScript with no build step. It loads its days with `fetch`, so to run it locally start a web server in this folder (`python3 -m http.server`) and open the address it prints.

- `app.js`: the desk, chart drawing and results
- `sim.js`: cities, difficulty and scoring, and how a stored day becomes reports and charts
- `events.js`: the stories shown after well-known days
- `days/`: one JSON file and one satellite strip per day
- `map.js`: coastline, simplified from Natural Earth (public domain)

## Where the weather comes from

- Station reports: NOAA Integrated Surface Database
- Official maximums and rain: GHCN-Daily (Bureau of Meteorology stations)
- Satellite pictures: NOAA GridSat-B1 infrared
- The weather between stations and between report times: ERA5 reanalysis (Copernicus Climate Change Service), adjusted towards the station reports

The radar and balloon ascent are rebuilt from ERA5. The computer guidance and the words spoken on the phone are invented.
