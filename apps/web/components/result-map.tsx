"use client";

import { useEffect, useRef, useState } from "react";

export type MapPoint = { lng: number; lat: number; title: string; href: string };

const token = process.env.NEXT_PUBLIC_MAPBOX_TOKEN ?? "";

/** Mapbox draws with WebGL. Browsers with hardware acceleration off have none. */
function hasWebGL(): boolean {
  try {
    const canvas = document.createElement("canvas");
    return Boolean(canvas.getContext("webgl2") ?? canvas.getContext("webgl"));
  } catch {
    return false;
  }
}

async function loadMapbox() {
  if (!hasWebGL()) throw new Error("WebGL is not available");
  return import("mapbox-gl");
}

const MAP_FAILED_TEXT =
  "The map can't open in this browser. WebGL is off, which usually means hardware acceleration is turned off in the browser settings.";

/** Mapbox is fetched only after Show map. Worldview IN. */
export function ResultMap({ points }: { points: MapPoint[] }) {
  const [open, setOpen] = useState(false);
  if (!open) {
    return (
      <button
        type="button"
        className="inline-flex min-h-14 items-center justify-center rounded-[10px] border border-line px-5 text-lg font-semibold text-navy"
        onClick={() => setOpen(true)}
      >
        Show map
      </button>
    );
  }
  if (!token) {
    return <p className="text-lg text-navy/80">Add a Mapbox token to show the map.</p>;
  }
  return <MapCanvas points={points} />;
}

function MapCanvas({ points }: { points: MapPoint[] }) {
  const node = useRef<HTMLDivElement>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const container = node.current;
    if (!container) return;
    let map: { remove: () => void } | undefined;
    let cancelled = false;
    void loadMapbox()
      .then(async (mapbox) => {
        if (cancelled) return;
        await import("mapbox-gl/dist/mapbox-gl.css");
        const mapboxgl = mapbox.default;
        mapboxgl.accessToken = token;
        const first = points[0];
        const created = new mapboxgl.Map({
          container,
          style: "mapbox://styles/mapbox/streets-v12",
          center: first ? [first.lng, first.lat] : [91.7362, 26.1445],
          zoom: 12,
          worldview: "IN",
        });
        map = created;
        created.addControl(new mapboxgl.NavigationControl({ showCompass: false }));
        for (const point of points) {
          const popup = new mapboxgl.Popup({ offset: 24 }).setHTML(
            `<a href="${escapeHtml(point.href)}">${escapeHtml(point.title)}</a>`,
          );
          new mapboxgl.Marker()
            .setLngLat([point.lng, point.lat])
            .setPopup(popup)
            .addTo(created);
        }
        created.on("error", () => {
          if (!cancelled) setFailed(true);
        });
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      });
    return () => {
      cancelled = true;
      map?.remove();
    };
  }, [points]);

  if (failed) {
    return (
      <p className="rounded-2xl border border-line bg-mist px-4 py-5 text-sm leading-6 text-muted">
        {MAP_FAILED_TEXT}
      </p>
    );
  }
  return <div ref={node} className="h-80 w-full overflow-hidden rounded-2xl" />;
}

/** Mapbox loads only after the partner opens the pin map. Worldview IN. */
type Place = { label: string; detail: string; longitude: number; latitude: number };

/** Mapbox geocoding, India only, nearest to the given point first. */
async function searchPlaces(query: string, near: { longitude: number; latitude: number }): Promise<Place[]> {
  const url = new URL("https://api.mapbox.com/search/geocode/v6/forward");
  url.searchParams.set("q", query);
  url.searchParams.set("country", "in");
  url.searchParams.set("language", "en");
  url.searchParams.set("limit", "5");
  url.searchParams.set("proximity", `${near.longitude},${near.latitude}`);
  url.searchParams.set("access_token", token);
  const response = await fetch(url);
  if (!response.ok) return [];
  const body = (await response.json()) as {
    features?: {
      properties?: {
        name?: string;
        full_address?: string;
        place_formatted?: string;
        coordinates?: { longitude?: number; latitude?: number };
      };
    }[];
  };
  return (body.features ?? []).flatMap((feature) => {
    const props = feature.properties;
    const lng = props?.coordinates?.longitude;
    const lat = props?.coordinates?.latitude;
    if (!props?.name || lng == null || lat == null) return [];
    return [
      {
        label: props.name,
        detail: props.place_formatted ?? props.full_address ?? "",
        longitude: lng,
        latitude: lat,
      },
    ];
  });
}

/** The address Mapbox has for a point, for filling the form after a map pick. */
async function addressAt(longitude: number, latitude: number): Promise<string> {
  const url = new URL("https://api.mapbox.com/search/geocode/v6/reverse");
  url.searchParams.set("longitude", String(longitude));
  url.searchParams.set("latitude", String(latitude));
  url.searchParams.set("language", "en");
  url.searchParams.set("limit", "1");
  url.searchParams.set("access_token", token);
  try {
    const response = await fetch(url);
    if (!response.ok) return "";
    const body = (await response.json()) as {
      features?: { properties?: { full_address?: string; name?: string } }[];
    };
    const props = body.features?.[0]?.properties;
    return props?.full_address ?? props?.name ?? "";
  } catch {
    return "";
  }
}

/**
 * Search a place or pick it on the map. Both sit side by side; whichever the
 * person uses sets the pin. The map has "Use my current location" and a pin
 * that can be dragged or moved with a tap.
 */
export function LocationPicker({
  longitude,
  latitude,
  onPick,
  onAddress,
}: {
  longitude: number;
  latitude: number;
  onPick: (longitude: number, latitude: number) => void;
  onAddress?: (address: string) => void;
}) {
  const [query, setQuery] = useState("");
  const [places, setPlaces] = useState<Place[]>([]);
  const [searching, setSearching] = useState(false);
  const [listOpen, setListOpen] = useState(false);
  const [mapOpen, setMapOpen] = useState(false);
  const [locating, setLocating] = useState(false);
  const [note, setNote] = useState("");
  const [center, setCenter] = useState({ longitude, latitude });
  const [mapFailed, setMapFailed] = useState(false);
  // Text we put in the box ourselves (a chosen result or an address) is not a new search.
  const filled = useRef("");

  useEffect(() => {
    const text = query.trim();
    if (text.length < 3 || !token || query === filled.current) return;
    let stale = false;
    const timer = window.setTimeout(() => {
      setSearching(true);
      searchPlaces(text, center)
        .then((found) => {
          if (stale) return;
          setPlaces(found);
          setListOpen(true);
        })
        .catch(() => {
          if (!stale) setPlaces([]);
        })
        .finally(() => {
          if (!stale) setSearching(false);
        });
    }, 300);
    return () => {
      stale = true;
      window.clearTimeout(timer);
    };
    // Only the typed text should start a new search.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query]);

  function place(lng: number, lat: number, fill: boolean) {
    setCenter({ longitude: lng, latitude: lat });
    onPick(lng, lat);
    if (fill && onAddress) {
      void addressAt(lng, lat).then((address) => {
        if (address) {
          onAddress(address);
          filled.current = address;
          setQuery(address);
        }
      });
    }
  }

  function useMyLocation() {
    setNote("");
    if (!("geolocation" in navigator)) {
      setNote("This browser cannot share a location.");
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setLocating(false);
        setMapOpen(true);
        place(position.coords.longitude, position.coords.latitude, true);
      },
      () => {
        setLocating(false);
        setNote("Location was not shared. Search or tap the map instead.");
      },
      { enableHighAccuracy: true, timeout: 10_000 },
    );
  }

  if (!token) {
    return <p className="text-sm text-muted">Add a Mapbox token to search and show the map.</p>;
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex gap-2">
        <div className="relative min-w-0 flex-1">
          <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted">
            <svg aria-hidden="true" viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth={1.9} strokeLinecap="round">
              <circle cx="10.8" cy="10.8" r="6.8" />
              <path d="m16 16 5 5" />
            </svg>
          </span>
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onFocus={() => places.length && query !== filled.current && setListOpen(true)}
            onBlur={() => window.setTimeout(() => setListOpen(false), 150)}
            placeholder="Search a place or street"
            aria-label="Search a place"
            autoComplete="off"
            className="w-full pl-10!"
          />
          {listOpen && query.trim().length >= 3 && (places.length > 0 || searching) ? (
            <ul className="absolute inset-x-0 top-full z-30 mt-1 overflow-hidden rounded-2xl border border-line bg-white shadow-[0_16px_40px_rgba(9,38,91,0.16)]">
              {searching && places.length === 0 ? (
                <li className="px-4 py-3 text-sm text-muted">Searching…</li>
              ) : null}
              {places.map((found) => (
                <li key={`${found.longitude},${found.latitude},${found.label}`}>
                  <button
                    type="button"
                    onMouseDown={(event) => event.preventDefault()}
                    onClick={() => {
                      const text = found.detail ? `${found.label}, ${found.detail}` : found.label;
                      filled.current = text;
                      setQuery(text);
                      setListOpen(false);
                      setMapOpen(true);
                      place(found.longitude, found.latitude, false);
                      onAddress?.(text);
                    }}
                    className="flex w-full items-start gap-3 px-4 py-3 text-left hover:bg-mist"
                  >
                    <span className="mt-0.5 text-blue">
                      <svg aria-hidden="true" viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
                        <path d="M12 21s-6.5-5.7-6.5-11a6.5 6.5 0 0 1 13 0c0 5.3-6.5 11-6.5 11z" />
                        <circle cx="12" cy="10" r="2.2" />
                      </svg>
                    </span>
                    <span className="flex min-w-0 flex-col">
                      <span className="truncate text-sm font-semibold text-navy">{found.label}</span>
                      {found.detail ? (
                        <span className="truncate text-xs text-muted">{found.detail}</span>
                      ) : null}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          ) : null}
        </div>
        <button
          type="button"
          onClick={() => setMapOpen((open) => !open)}
          aria-pressed={mapOpen}
          className={`inline-flex min-h-11 shrink-0 items-center gap-2 rounded-xl border px-4 text-sm font-semibold ${
            mapOpen ? "border-blue bg-blue text-white" : "border-sky-line bg-sky text-blue hover:bg-white"
          }`}
        >
          <svg aria-hidden="true" viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round">
            <path d="m9 4-6 2.5v13.5L9 17.5l6 2.5 6-2.5V4l-6 2.5Z" />
            <path d="M9 4v13.5M15 6.5V20" />
          </svg>
          {mapOpen ? "Hide map" : "Map"}
        </button>
      </div>

      {mapOpen && mapFailed ? (
        <div className="flex flex-col items-start gap-3 rounded-2xl border border-line bg-mist p-4 sm:p-5">
          <p className="text-sm font-bold text-navy">The map can&apos;t open here</p>
          <p className="text-sm leading-6 text-muted">
            WebGL is off in this browser, usually because hardware acceleration is turned
            off. Search for the place above, or use your current location to set the pin.
          </p>
          <button
            type="button"
            onClick={useMyLocation}
            disabled={locating}
            className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-sky-line bg-white px-3 text-sm font-semibold text-blue disabled:opacity-70"
          >
            <svg aria-hidden="true" viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth={1.9} strokeLinecap="round">
              <circle cx="12" cy="12" r="3" />
              <circle cx="12" cy="12" r="7.5" />
              <path d="M12 2v2.5M12 19.5V22M2 12h2.5M19.5 12H22" />
            </svg>
            {locating ? "Finding you…" : "Use my current location"}
          </button>
        </div>
      ) : mapOpen ? (
        <div className="relative">
          <PinCanvas
            longitude={center.longitude}
            latitude={center.latitude}
            onPick={(lng, lat) => place(lng, lat, true)}
            onFail={() => setMapFailed(true)}
          />
          <button
            type="button"
            onClick={useMyLocation}
            disabled={locating}
            className="absolute top-3 left-3 z-10 inline-flex min-h-10 items-center gap-2 rounded-xl bg-white px-3 text-sm font-semibold text-blue shadow-[0_6px_18px_rgba(9,38,91,0.2)] disabled:opacity-70"
          >
            <svg aria-hidden="true" viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth={1.9} strokeLinecap="round">
              <circle cx="12" cy="12" r="3" />
              <circle cx="12" cy="12" r="7.5" />
              <path d="M12 2v2.5M12 19.5V22M2 12h2.5M19.5 12H22" />
            </svg>
            {locating ? "Finding you…" : "Use my current location"}
          </button>
          <p className="pointer-events-none absolute inset-x-3 bottom-3 z-10 mx-auto w-fit rounded-full bg-navy/80 px-3 py-1 text-center text-xs font-semibold text-white">
            Drag the pin or tap the map to adjust
          </p>
        </div>
      ) : (
        <button
          type="button"
          onClick={useMyLocation}
          disabled={locating}
          className="inline-flex min-h-10 w-fit items-center gap-2 text-sm font-semibold text-blue disabled:opacity-70"
        >
          <svg aria-hidden="true" viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth={1.9} strokeLinecap="round">
            <circle cx="12" cy="12" r="3" />
            <circle cx="12" cy="12" r="7.5" />
            <path d="M12 2v2.5M12 19.5V22M2 12h2.5M19.5 12H22" />
          </svg>
          {locating ? "Finding you…" : "Use my current location"}
        </button>
      )}
      {note ? <p className="text-sm text-muted">{note}</p> : null}
    </div>
  );
}

function PinCanvas({
  longitude,
  latitude,
  onPick,
  onFail,
}: {
  longitude: number;
  latitude: number;
  onPick: (longitude: number, latitude: number) => void;
  onFail: () => void;
}) {
  const node = useRef<HTMLDivElement>(null);
  const pick = useRef(onPick);
  const fail = useRef(onFail);
  const start = useRef({ longitude, latitude });
  const view = useRef<{
    map: { flyTo: (options: { center: [number, number]; zoom?: number }) => void };
    marker: { setLngLat: (point: [number, number]) => unknown; getLngLat: () => { lng: number; lat: number } };
  } | null>(null);

  useEffect(() => {
    pick.current = onPick;
    fail.current = onFail;
  }, [onPick, onFail]);

  // A search result or "my location" moves the pin and the view.
  useEffect(() => {
    const current = view.current;
    if (!current) return;
    const at = current.marker.getLngLat();
    if (Math.abs(at.lng - longitude) < 1e-7 && Math.abs(at.lat - latitude) < 1e-7) return;
    current.marker.setLngLat([longitude, latitude]);
    current.map.flyTo({ center: [longitude, latitude], zoom: 16 });
  }, [longitude, latitude]);

  useEffect(() => {
    const container = node.current;
    if (!container) return;
    const { longitude: lng, latitude: lat } = start.current;
    let map: { remove: () => void } | undefined;
    let cancelled = false;
    void loadMapbox()
      .then(async (mapbox) => {
        if (cancelled) return;
        await import("mapbox-gl/dist/mapbox-gl.css");
        const mapboxgl = mapbox.default;
        mapboxgl.accessToken = token;
        const created = new mapboxgl.Map({
          container,
          style: "mapbox://styles/mapbox/streets-v12",
          center: [lng, lat],
          zoom: 15,
          worldview: "IN",
        });
        map = created;
        created.addControl(new mapboxgl.NavigationControl({ showCompass: false }), "top-right");
        const marker = new mapboxgl.Marker({ draggable: true, color: "#0755e8" })
          .setLngLat([lng, lat])
          .addTo(created);
        view.current = { map: created, marker };
        marker.on("dragend", () => {
          const at = marker.getLngLat();
          pick.current(at.lng, at.lat);
        });
        created.on("click", (event) => {
          marker.setLngLat(event.lngLat);
          pick.current(event.lngLat.lng, event.lngLat.lat);
        });
        created.on("error", () => {
          if (!cancelled) fail.current();
        });
      })
      .catch(() => {
        if (!cancelled) fail.current();
      });
    return () => {
      cancelled = true;
      view.current = null;
      map?.remove();
    };
  }, []);

  return <div ref={node} className="h-80 w-full overflow-hidden rounded-2xl ring-1 ring-line" />;
}

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}
