// The home page globe's map: real country shapes in the journal's ink-on-paper colours.
import { feature, mesh } from "topojson-client";
import type { Topology, GeometryCollection } from "topojson-specification";
import type { Feature, FeatureCollection, Geometry, MultiLineString } from "geojson";
import { geoContains, geoGraticule, geoPath, type GeoProjection } from "d3-geo";
import world from "world-atlas/countries-110m.json";

const topo = world as unknown as Topology<{ countries: GeometryCollection; land: GeometryCollection }>;
const countries = (feature(topo, topo.objects.countries) as FeatureCollection<Geometry>).features;
const land = feature(topo, topo.objects.land) as FeatureCollection<Geometry>;
const borders = mesh(topo, topo.objects.countries, (a, b) => a !== b) as MultiLineString;
const graticule = geoGraticule().step([15, 15])(); // A light grid every 15 degrees

const INK = {
  ocean: "#fbf7ee",
  land: "#e7dcc3",
  visited: "#d3c29b", // a shade darker, for countries with a finished trip
  border: "#5c4a3a",
  coast: "#3f3227",
  grid: "rgba(92,74,58,0.12)",
  shade: 0.18, // how dark the far edge of the ball gets
};

export type Country = Feature<Geometry>;

/** The countries these places are in (places out at sea, or in countries too small for the map, are skipped). */
export function countriesAt(places: { lat: number; lng: number }[]): Country[] {
  const found = new Set<Country>();
  for (const { lat, lng } of places) {
    const country = countries.find(c => geoContains(c, [lng, lat]));
    if (country) found.add(country);
  }
  return [...found];
}

/** Draws the globe as the projection currently sees it: sea, grid, land, borders, coast, then light and outline. */
export function paintGlobe(ctx: CanvasRenderingContext2D, projection: GeoProjection, visited: Country[] = []) {
  const path = geoPath(projection, ctx);
  const [x, y] = projection.translate();
  const radius = projection.scale();
  const stroke = (shape: Parameters<typeof path>[0], colour: string, width: number) => {
    ctx.beginPath(); path(shape); ctx.strokeStyle = colour; ctx.lineWidth = width; ctx.stroke();
  };

  ctx.beginPath(); path({ type: "Sphere" }); ctx.fillStyle = INK.ocean; ctx.fill();
  stroke(graticule, INK.grid, 0.5);
  ctx.beginPath(); path(land); ctx.fillStyle = INK.land; ctx.fill();
  if (visited.length) {
    ctx.beginPath(); for (const country of visited) path(country);
    ctx.fillStyle = INK.visited; ctx.fill();
  }
  stroke(borders, INK.border, 0.5);
  stroke(land, INK.coast, 0.9);

  // A soft light from the upper left so the flat drawing reads as a ball
  const light = ctx.createRadialGradient(x - radius * 0.35, y - radius * 0.4, radius * 0.1, x, y, radius);
  light.addColorStop(0, "rgba(255,255,255,0.25)");
  light.addColorStop(0.6, "rgba(0,0,0,0)");
  light.addColorStop(1, `rgba(60,40,20,${INK.shade})`);
  ctx.beginPath(); ctx.arc(x, y, radius, 0, Math.PI * 2); ctx.fillStyle = light; ctx.fill();

  stroke({ type: "Sphere" }, INK.coast, 1.2);
}
