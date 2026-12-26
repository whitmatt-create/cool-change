// Well-known days. The player only learns which one it was after the forecast is marked.
const ASH = ['Ash Wednesday, AIDR Knowledge Hub', 'https://knowledge.aidr.org.au/resources/bushfire-ash-wednesday-1983/'];
const EVENTS = {
  mel19830208: { name: 'The Melbourne dust storm', story: [
    'After months of drought, a wall of dust from the Mallee swept over Melbourne just before 3 pm. The temperature had reached 43.2°, a February record at the time.',
    'Visibility fell to about 100 metres within minutes. Trees came down, houses were damaged and people sheltered in doorways. By 4 pm the worst was over. Around 50,000 tonnes of topsoil had been stripped from the Mallee, and roughly 1,000 tonnes of it landed on the city.',
    'Eight days later the same drought led to Ash Wednesday.'], links: [['Melbourne dust storm, Wikipedia', 'https://en.wikipedia.org/wiki/Melbourne_dust_storm']] },
  mel19830216: { name: 'Ash Wednesday', story: [
    'Bushfires burned across Victoria and South Australia after a long drought, with temperatures in the high 30s to mid 40s, humidity mostly under 15% and strong to gale-force winds.',
    'The cool change you were timing brought no relief. It reached Lorne at about 6:40 pm and Cockatoo soon after 9 pm. As the wind swung round, the long sides of the fires became wide new fronts.',
    '75 people died, 47 in Victoria and 28 in South Australia. About 2,000 homes were destroyed. Forecasting the time of a wind change is still one of the most important jobs on a fire day.'],
    links: [ASH, ['Ash Wednesday, Victoria\'s Forests and Bushfire Heritage', 'https://victoriasforestsbushfireheritage.com/2023/02/16/ash-wednesday-16-february-1983/']] },
  ade19830216: { name: 'Ash Wednesday', story: [
    'Bushfires burned across South Australia and Victoria after a long drought, with temperatures in the high 30s to mid 40s, humidity mostly under 15% and strong to gale-force winds. In South Australia the cold front brought winds of 90 to 100 km/h.',
    '28 people died in South Australia, including three volunteer firefighters, and 383 homes were destroyed. Another 47 people died in Victoria.',
    'The wind change turned the long sides of the fires into wide new fronts. Forecasting its timing is still one of the most important jobs on a fire day.'], links: [ASH] },
  ade19800220: { name: 'The first Ash Wednesday', story: [
    'Three years before the better-known Ash Wednesday, a fire broke out in the Adelaide Hills on the same day of the church calendar. It had smouldered for about two weeks before hot winds fanned it into life.',
    'It destroyed 51 homes and burned about 8,000 hectares in one day.'], links: [['Mount Lofty Ranges 1980, AIDR Knowledge Hub', 'https://knowledge.aidr.org.au/resources/bushfire-mount-lofty-ranges-south-australia-1980']] },
  syd19841108: { name: 'The Sydney storms of November 1984', story: [
    'Slow-moving storms flooded Sydney. The city gauge collected 234.6 mm in the 24 hours to 9 am the next day.',
    'Thousands of homes were flooded and hundreds of people had to leave. There was little on the morning chart to suggest anything so extreme, which is what makes storms like these so hard to forecast.'], links: [['Sydney floods 1984, AIDR Knowledge Hub', 'https://knowledge.aidr.org.au/resources/flood-sydney-1984/']] },
  syd19860805: { name: 'Sydney\'s great deluge', story: [
    'The city gauge collected 327.6 mm in the 24 hours to 9 am the next day.',
    'Six people died and about 10,000 homes were affected. The Hawkesbury and Georges rivers flooded, and floodwater covered the bridge at Milperra.'], links: [['Sydney floods 1986, AIDR Knowledge Hub', 'https://knowledge.aidr.org.au/resources/flood-sydney-1986/']] },
  bri19850118: { name: 'The Brisbane hailstorm', story: [
    'A calm, warm morning ended in one of Australia\'s most expensive storms. It struck at about 5 pm on a Friday, in peak hour, with hail the size of tennis balls.',
    'A gust at Brisbane Airport reached 101 knots, or about 184 km/h. More than 20,000 houses had roof damage and 2,000 lost their roofs.'], links: [['High-impact thunderstorms of Brisbane, CSIRO Publishing', 'https://publish.csiro.au/es/Fulltext/ES19017']] },
  dar19810311: { name: 'Cyclone Max', story: [
    'Tropical Cyclone Max was closing in while you were on shift. It passed close to Darwin the next day, 12 March 1981.',
    'Damage to buildings was minor, but many trees were uprooted. Some fell on power lines and blacked out parts of the city.'], links: [['Tropical Cyclone Max, Bureau of Meteorology', 'https://www.bom.gov.au/cyclone/history/max.shtml']] },
  dar19850412: { name: 'Cyclone Gretel', story: [
    'Tropical Cyclone Gretel was heading for Darwin. It passed the city at 6:50 am the next morning, with gusts to 117 km/h at the airport and a lowest pressure of 984 hPa.',
    'Trees came down around the city and there were about 700 insurance claims, but no casualties were reported.'], links: [['Tropical Cyclone Gretel, Bureau of Meteorology', 'https://www.bom.gov.au/cyclone/history/gretel.shtml']] },
  per19890401: { name: 'The remains of Cyclone Ned', story: [
    'Ned had been a category 4 cyclone off Exmouth three days earlier. What was left of it crossed near Perth on the morning of your shift.',
    'Strong winds were reported at Rottnest Island and around Rockingham, with power cuts and isolated roof damage.'], links: [['Tropical Cyclone Ned, Bureau of Meteorology', 'https://www.bom.gov.au/cyclone/history/ned.shtml']] },
  hob19860724: { name: 'The night before Hobart\'s big snow', story: [
    'Overnight, after your shift, snow fell in Hobart right through the city. By morning on 25 July 1986 there were about eight centimetres, reported as the heaviest fall since 1921.',
    'Schools closed, and most of the main roads into the city were shut until almost midday.'], links: [['Weather and climate of Tasmania, Australian Bureau of Statistics', 'https://www.abs.gov.au/Ausstats/abs@.nsf/0/581383B5940D06F5CA25710E00756148'], ['Hobart\'s 1986 big snow, WillyWeather', 'https://www.willyweather.com.au/news/5876/skiing+over+the+tasman+bridge%3a+moments+that+marked+hobart%27s+1986+%27big+snow%27.html']] },
};
