"use client";

import { useEffect, useRef, useState } from "react";

export type MapPoint = { lng: number; lat: number; title: string; href: string };

const token = process.env.NEXT_PUBLIC_MAPBOX_TOKEN ?? "";

export function LocateButton() {
  const [error, setError] = useState("");
  return (
    <div className="flex flex-col gap-2">
      <button
        type="button"
        className="inline-flex min-h-12 items-center text-lg font-semibold text-blue"
        onClick={() => {
          navigator.geolocation.getCurrentPosition(
            (position) => {
              const params = new URLSearchParams(window.location.search);
              params.set("lat", String(position.coords.latitude));
              params.set("lng", String(position.coords.longitude));
              window.location.search = params.toString();
            },
            () => setError("Location was not shared. Distance stays from the town."),
          );
        }}
      >
        Use my location for distance
      </button>
      {error ? <p className="text-base text-navy/80">{error}</p> : null}
    </div>
  );
}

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
    void import("mapbox-gl")
      .then(async (mapbox) => {
        if (cancelled) return;
        await import("mapbox-gl/dist/mapbox-gl.css");
        const mapboxgl = mapbox.default;
        mapboxgl.accessToken = token;
        const first = points[0];
        const created = new mapboxgl.Map({
          container,
          style: "mapbox://styles/mapbox/streets-v12",
          center: first ? [first.lng, first.lat] : [90.2667, 26.4],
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

  if (failed) return <p className="text-lg text-navy/80">The map did not load.</p>;
  return <div ref={node} className="h-80 w-full overflow-hidden rounded-2xl" />;
}

/** Mapbox loads only after the partner opens the pin map. Worldview IN. */
export function PinDrop({
  longitude,
  latitude,
  onPick,
}: {
  longitude: number;
  latitude: number;
  onPick: (longitude: number, latitude: number) => void;
}) {
  const [open, setOpen] = useState(false);
  if (!open) {
    return (
      <button
        type="button"
        className="inline-flex min-h-14 items-center justify-center rounded-[10px] border border-line px-5 text-lg font-semibold text-navy"
        onClick={() => setOpen(true)}
      >
        Drop a pin on the map
      </button>
    );
  }
  if (!token) {
    return <p className="text-lg text-navy/80">Add a Mapbox token to show the map.</p>;
  }
  return <PinCanvas longitude={longitude} latitude={latitude} onPick={onPick} />;
}

function PinCanvas({
  longitude,
  latitude,
  onPick,
}: {
  longitude: number;
  latitude: number;
  onPick: (longitude: number, latitude: number) => void;
}) {
  const node = useRef<HTMLDivElement>(null);
  const pick = useRef(onPick);
  const start = useRef({ longitude, latitude });
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    pick.current = onPick;
  }, [onPick]);

  useEffect(() => {
    const container = node.current;
    if (!container) return;
    const { longitude: lng, latitude: lat } = start.current;
    let map: { remove: () => void } | undefined;
    let cancelled = false;
    void import("mapbox-gl")
      .then(async (mapbox) => {
        if (cancelled) return;
        await import("mapbox-gl/dist/mapbox-gl.css");
        const mapboxgl = mapbox.default;
        mapboxgl.accessToken = token;
        const created = new mapboxgl.Map({
          container,
          style: "mapbox://styles/mapbox/streets-v12",
          center: [lng, lat],
          zoom: 13,
          worldview: "IN",
        });
        map = created;
        created.addControl(new mapboxgl.NavigationControl({ showCompass: false }));
        const marker = new mapboxgl.Marker().setLngLat([lng, lat]).addTo(created);
        created.on("click", (event) => {
          marker.setLngLat(event.lngLat);
          pick.current(event.lngLat.lng, event.lngLat.lat);
        });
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
  }, []);

  if (failed) return <p className="text-lg text-navy/80">The map did not load.</p>;
  return <div ref={node} className="h-80 w-full overflow-hidden rounded-2xl" />;
}

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}
