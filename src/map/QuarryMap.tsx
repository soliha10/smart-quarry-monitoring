/**
 * GIS map: the national programme objects, and the К-07 object view with the orthophoto of the latest
 * survey, the approved contour, the actual pit edge, the zone requiring a check, the survey zone and route,
 * events and the live drone.
 */
import maplibregl, { type GeoJSONSource, type ImageSource, type StyleSpecification } from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import { useEffect, useRef, useState } from "react";
import { cycleOf, K07_CENTER, objects } from "@/data/objects";
import { fromLocal, type LngLat, type XY } from "@/lib/geo";
import { APPROVED, deviation, pitEdge } from "@/quarry/analysis";
import { AREA, type Epoch } from "@/quarry/model";
import { useOrtho } from "@/quarry/bake";
import { flightPath, poseAt } from "@/sim/flight";
import { useApp, type Payload } from "@/store/app";

const STYLE_URL = "https://tiles.openfreemap.org/styles/dark";
let stylePromise: Promise<StyleSpecification | string> | null = null;
function baseStyle() {
  stylePromise ??= fetch(STYLE_URL, { signal: AbortSignal.timeout(4000) })
    .then((r) => (r.ok ? (r.json() as Promise<StyleSpecification>) : Promise.reject()))
    .catch(() => ({ version: 8 as const, glyphs: "https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf", sources: {}, layers: [{ id: "bg", type: "background" as const, paint: { "background-color": "#0b1020" } }] }));
  return stylePromise;
}
const BLANK = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=";
const ll = (p: XY) => fromLocal(K07_CENTER, p);
const ring = (pts: XY[]) => [...pts.map(ll), ll(pts[0])];
const fc = (features: GeoJSON.Feature[]): GeoJSON.FeatureCollection => ({ type: "FeatureCollection", features });
/** Box around every programme object, so the national view always shows all of them. */
function nationalBounds(): [LngLat, LngLat] {
  const pts = objects().map((o) => o.at);
  const xs = pts.map((p) => p[0]);
  const ys = pts.map((p) => p[1]);
  return [
    [Math.min(...xs), Math.min(...ys)],
    [Math.max(...xs), Math.max(...ys)],
  ];
}
const FIT_PADDING = { top: 64, bottom: 36, left: 44, right: 44 };
const CYCLE_COLOR = { OK: "#22c55e", DUE: "#f59e0b", OVERDUE: "#ef4444" };

export interface QuarryMapProps {
  view: "national" | "object";
  epoch?: Epoch;
  layers?: { ortho?: boolean; boundary?: boolean; edge?: boolean; deviation?: boolean; events?: boolean };
  route?: Payload | null;
  onObject?: (id: string) => void;
  onEvent?: (id: string) => void;
  className?: string;
}

export function QuarryMap(props: QuarryMapProps) {
  const el = useRef<HTMLDivElement>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const [ready, setReady] = useState(false);
  const drone = useRef<maplibregl.Marker | null>(null);
  const propsRef = useRef(props);
  propsRef.current = props;

  useEffect(() => {
    let disposed = false;
    baseStyle().then((style) => {
      if (disposed || !el.current) return;
      const map = new maplibregl.Map({ container: el.current, style, ...(props.view === "national" ? { bounds: nationalBounds(), fitBoundsOptions: { padding: FIT_PADDING } } : { center: K07_CENTER, zoom: 14.1 }), attributionControl: { compact: true } });
      mapRef.current = map;
      map.addControl(new maplibregl.NavigationControl({ showCompass: false }), "bottom-right");
      map.addControl(new maplibregl.ScaleControl({ unit: "metric" }), "bottom-left");
      map.on("load", () => {
        if (disposed) return;
        const h = AREA / 2;
        map.addSource("ortho", { type: "image", url: BLANK, coordinates: [ll([-h, h]), ll([h, h]), ll([h, -h]), ll([-h, -h])] });
        map.addLayer({ id: "ortho", type: "raster", source: "ortho", paint: { "raster-fade-duration": 0 } });
        map.addSource("lines", { type: "geojson", data: fc([]) });
        map.addLayer({ id: "dev-fill", type: "fill", source: "lines", filter: ["==", ["get", "k"], "dev"], paint: { "fill-color": "#ef4444", "fill-opacity": 0.45 } });
        map.addLayer({ id: "zone", type: "line", source: "lines", filter: ["==", ["get", "k"], "zone"], paint: { "line-color": "#a78bfa", "line-width": 1.5, "line-dasharray": [3, 2] } });
        map.addLayer({ id: "route", type: "line", source: "lines", filter: ["==", ["get", "k"], "route"], paint: { "line-color": "#e2e8f0", "line-width": 1.2, "line-opacity": 0.7, "line-dasharray": [1, 1.5] } });
        map.addLayer({ id: "approved", type: "line", source: "lines", filter: ["==", ["get", "k"], "approved"], paint: { "line-color": "#22d3ee", "line-width": 2.2, "line-dasharray": [3, 1.5] } });
        map.addLayer({ id: "edge", type: "line", source: "lines", filter: ["==", ["get", "k"], "edge"], paint: { "line-color": "#f8fafc", "line-width": 1.6 } });
        map.addLayer({ id: "dev-line", type: "line", source: "lines", filter: ["==", ["get", "k"], "dev"], paint: { "line-color": "#f87171", "line-width": 2 } });
        map.addSource("events", { type: "geojson", data: fc([]) });
        map.addLayer({ id: "events", type: "circle", source: "events", paint: { "circle-radius": 8, "circle-color": ["get", "color"], "circle-stroke-color": "#0b1020", "circle-stroke-width": 2 } });
        map.addLayer({ id: "events-label", type: "symbol", source: "events", layout: { "text-field": ["get", "code"], "text-font": ["Noto Sans Regular"], "text-size": 11, "text-offset": [0, 1.4], "text-anchor": "top" }, paint: { "text-color": "#fde68a", "text-halo-color": "#0b1020", "text-halo-width": 1.4 } });
        map.addSource("objects", { type: "geojson", data: fc(objects().map((o) => ({ type: "Feature", properties: { id: o.id, code: o.code, color: CYCLE_COLOR[cycleOf(o)], main: o.modelled ? 1 : 0 }, geometry: { type: "Point", coordinates: o.at } }))) });
        map.addLayer({ id: "objects", type: "circle", source: "objects", maxzoom: 11, paint: { "circle-radius": ["case", ["==", ["get", "main"], 1], 8, 3.5], "circle-color": ["get", "color"], "circle-stroke-color": ["case", ["==", ["get", "main"], 1], "#fff", "#0b1020"], "circle-stroke-width": ["case", ["==", ["get", "main"], 1], 2.5, 1] } });
        map.addLayer({ id: "objects-label", type: "symbol", source: "objects", maxzoom: 11, filter: ["==", ["get", "main"], 1], layout: { "text-field": ["get", "code"], "text-font": ["Noto Sans Regular"], "text-size": 12, "text-offset": [0, 1.3], "text-anchor": "top" }, paint: { "text-color": "#fff", "text-halo-color": "#0b1020", "text-halo-width": 1.4 } });
        map.on("click", "objects", (e) => {
          const f = e.features?.[0];
          if (f) propsRef.current.onObject?.(String(f.properties.id));
        });
        map.on("click", "events", (e) => {
          const f = e.features?.[0];
          if (f) propsRef.current.onEvent?.(String(f.properties.id));
        });
        for (const l of ["objects", "events"]) {
          map.on("mouseenter", l, () => (map.getCanvas().style.cursor = "pointer"));
          map.on("mouseleave", l, () => (map.getCanvas().style.cursor = ""));
        }
        setReady(true);
      });
    });
    return () => {
      disposed = true;
      mapRef.current?.remove();
      mapRef.current = null;
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const storeEpoch = useApp((s) => s.epoch);
  const epoch = props.epoch ?? storeEpoch;
  const url = useOrtho(epoch);
  const events = useApp((s) => s.events);
  const L = props.layers ?? { ortho: true, boundary: true, edge: true, deviation: true, events: true };

  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map) return;
    const h = AREA / 2;
    try {
      if (url) (map.getSource("ortho") as ImageSource).updateImage({ url, coordinates: [ll([-h, h]), ll([h, h]), ll([h, -h]), ll([-h, -h])] });
    } catch {
      /* the map is being removed */
    }
    map.setLayoutProperty("ortho", "visibility", L.ortho === false ? "none" : "visible");
    const feats: GeoJSON.Feature[] = [];
    if (L.boundary !== false) feats.push({ type: "Feature", properties: { k: "approved" }, geometry: { type: "LineString", coordinates: ring(APPROVED) } });
    if (L.edge !== false) feats.push({ type: "Feature", properties: { k: "edge" }, geometry: { type: "LineString", coordinates: ring(pitEdge(epoch)) } });
    const d = deviation(epoch);
    if (d && L.deviation !== false) feats.push({ type: "Feature", properties: { k: "dev" }, geometry: { type: "Polygon", coordinates: [ring(d.zone)] } });
    if (props.route) {
      const path = flightPath(props.route);
      const xs = path.map((p) => p[0]);
      const ys = path.map((p) => p[1]);
      const z: XY[] = [[Math.min(...xs), Math.min(...ys)], [Math.max(...xs), Math.min(...ys)], [Math.max(...xs), Math.max(...ys)], [Math.min(...xs), Math.max(...ys)]];
      feats.push({ type: "Feature", properties: { k: "zone" }, geometry: { type: "LineString", coordinates: ring(z) } });
      feats.push({ type: "Feature", properties: { k: "route" }, geometry: { type: "LineString", coordinates: path.map(ll) } });
    }
    (map.getSource("lines") as GeoJSONSource).setData(fc(feats));
    (map.getSource("events") as GeoJSONSource).setData(
      fc(L.events === false ? [] : events.filter((e) => e.status !== "CLOSED").map((e) => ({ type: "Feature", properties: { id: e.id, code: e.code, color: e.kind === "VOLUME" ? "#38bdf8" : e.kind === "BOUNDARY" ? "#ef4444" : "#f59e0b" }, geometry: { type: "Point", coordinates: ll(e.at) } }))),
    );
  }, [ready, epoch, url, events, props.route, L.ortho, L.boundary, L.edge, L.deviation, L.events]);

  // live drone of a flying survey
  useEffect(() => {
    if (!ready) return;
    const t = setInterval(() => {
      const map = mapRef.current;
      if (!map) return;
      const s = useApp.getState().surveys.find((x) => x.status === "FLYING");
      if (!s) {
        drone.current?.remove();
        drone.current = null;
        return;
      }
      const p = poseAt(s.payload, s.progress);
      if (!drone.current) {
        const d = document.createElement("div");
        d.innerHTML = `<svg viewBox="0 0 40 40" width="30" height="30"><g stroke="#0b1020" stroke-width="5"><path d="M10 10L30 30M30 10L10 30"/></g><g stroke="#f8fafc" stroke-width="2.6"><path d="M10 10L30 30M30 10L10 30"/></g><g fill="#f59e0b" stroke="#0b1020" stroke-width="1.5"><circle cx="9" cy="9" r="5"/><circle cx="31" cy="9" r="5"/><circle cx="9" cy="31" r="5"/><circle cx="31" cy="31" r="5"/></g><rect x="15" y="14" width="10" height="12" rx="3" fill="#f8fafc" stroke="#0b1020" stroke-width="1.5"/></svg>`;
        drone.current = new maplibregl.Marker({ element: d, rotationAlignment: "map" }).setLngLat(ll(p.p)).addTo(map);
      }
      drone.current.setLngLat(ll(p.p)).setRotation(90 - (p.heading * 180) / Math.PI);
    }, 200);
    return () => clearInterval(t);
  }, [ready]);

  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map) return;
    if (props.view === "national") map.fitBounds(nationalBounds(), { padding: FIT_PADDING, duration: 1200 });
    else map.flyTo({ center: K07_CENTER, zoom: 14.1, duration: 1200 });
  }, [ready, props.view]);

  // The card can change size without a window resize (layout, sidebar); keep the map filling it and,
  // in the national view, keep every object in sight.
  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map || !el.current) return;
    const ro = new ResizeObserver(() => {
      map.resize();
      if (props.view === "national") map.fitBounds(nationalBounds(), { padding: FIT_PADDING, duration: 0 });
    });
    ro.observe(el.current);
    return () => ro.disconnect();
  }, [ready, props.view]);

  return <div ref={el} className={props.className ?? "h-full w-full"} />;
}
