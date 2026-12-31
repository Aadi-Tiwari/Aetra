import { page } from "../shared/motion.ts";
import { LinkButton } from "../ui/Button.tsx";
import { Words } from "../ui/Words.tsx";

export function End() {
  return (
    <>
      <section className="scene end" data-scene="end" id="start" aria-labelledby="end-title">
        <div className="stick">
          <div className="words" data-words>
            <Words id="end-title">Is a hospital near you closing?</Words>
            <p>Illinois posts applications to close on its <a href="https://hfsrb.illinois.gov/">review board's site</a>. If your hospital is on one of these maps, close it here first and see what changes.</p>
            <p className="actions"><LinkButton className="large" href={page("try.html")}>Try a hospital</LinkButton></p>
          </div>
        </div>
      </section>
      <footer className="site-footer" id="sources">
        <p className="big-name" aria-hidden="true">Aetra</p>
        <details>
          <summary>Sources</summary>
          <ul>
            <li><a href="https://hfsrb.illinois.gov/project.metrosouth-medical-center--blue-island--e-024-19.html">Illinois Health Facilities and Services Review Board, project E-024-19</a>: closure file, visits, drive-time table, hearing transcript</li>
            <li><a href="https://chicago.suntimes.com/business/2019/10/22/20926803/metrosouth-medical-center-close-quorum-health-blue-island-chicago">Chicago Sun-Times, October 22, 2019</a>: the vote, and the order to stay open</li>
            <li><a href="https://www.pressreader.com/usa/daily-southtown-sunday/20191027/281827170555241">Daily Southtown, October 27, 2019</a>: where the fire chief expected patients to go</li>
            <li>US Census Bureau: TIGER/Line 2025 streets, 2020 tract populations, American Community Survey 2020 to 2024</li>
            <li><a href="https://data.cityofchicago.org/d/6dvr-xwnh">City of Chicago rideshare trips</a>, January and February 2026</li>
            <li>Hospitals: Medicare list of November 2026 for Illinois and Texas, with shared-number campuses from the <a href="https://www.dshs.texas.gov/dshs-ems-trauma-systems/trauma-system-development/texas-trauma-facilities">Texas trauma list</a>, and the <a href="https://health.data.ny.gov/d/vn5v-hh5r">New York</a> and <a href="https://data.chhs.ca.gov/dataset/licensed-healthcare-facility-listing">California</a> state lists</li>
            <li><a href="https://data.hrsa.gov/">HRSA health center sites</a> and <a href="https://www.cdc.gov/places/">CDC PLACES</a></li>
            <li>Buildings, water and place names: <a href="https://docs.overturemaps.org/attribution/">Overture Maps Foundation</a>, © <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>. Terrain from Mapzen terrain tiles. Building heights checked against <a href="https://registry.opendata.aws/usgs-lidar/">USGS laser scans</a> in Chicago and Houston.</li>
            <li>Aerial photos of the ground, roofs and trees: USDA and USGS, <a href="https://apps.nationalmap.gov/">The National Map</a>. Around MetroSouth: © Cook County, Illinois, <a href="https://gis.cookcountyil.gov/imagery/rest/services/CookOrtho2025/ImageServer">2025 aerial imagery</a>. Brick, asphalt, grass and sky photos: <a href="https://polyhaven.com/">Poly Haven</a></li>
            <li>MetroSouth's seven floors: <a href="https://www.loopnet.com/Listing/2310-York-St-Blue-Island-IL/33151784">the building's sale listing</a></li>
          </ul>
        </details>
        <p>The city is a scale model of real building shapes and streets, with aerial photos on the ground and roofs. No open data shows walls from the street, so wall colors, doors and windows are drawn in, and so is the light. Near the hospital, parked cars stand where a 2025 photo shows them. Its own lots are nearly empty in that photo, taken more than five years after it closed. The moving cars are added. The hospital, cars and ambulance were modeled in Blender. MetroSouth follows its real outline and seven floors, and its walls, windows and signs are drawn in.</p>
      </footer>
    </>
  );
}
