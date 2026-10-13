import React, { useEffect, useMemo, useRef } from "react";
import { MapContainer, TileLayer, Polyline, CircleMarker, Marker, useMap } from "react-leaflet";
import L from "leaflet";
import "leaflet/dist/leaflet.css";

const INDIA = [22.5, 79];

/** A DivIcon avoids Leaflet's default marker images, which break under bundlers. */
const driverIcon = (heading) =>
  L.divIcon({
    className: "",
    iconSize: [44, 44],
    iconAnchor: [22, 22],
    html: `
      <div style="position:relative;width:44px;height:44px">
        <span style="position:absolute;inset:0;border-radius:9999px;background:rgba(201,160,74,.28);animation:secPulse 1.8s ease-out infinite"></span>
        <span style="position:absolute;inset:9px;border-radius:9999px;background:#1C1A17;border:3px solid #fff;box-shadow:0 2px 8px rgba(0,0,0,.35);display:flex;align-items:center;justify-content:center">
          <svg width="14" height="14" viewBox="0 0 24 24" style="transform:rotate(${Number.isFinite(heading) ? heading : 0}deg)">
            <path d="M12 2 L19 20 L12 16 L5 20 Z" fill="#E8C27A"/>
          </svg>
        </span>
      </div>
      <style>@keyframes secPulse{0%{transform:scale(.6);opacity:1}100%{transform:scale(1.4);opacity:0}}</style>`,
  });

function FitView({ points, follow, position }) {
  const map = useMap();
  const fitted = useRef(false);

  useEffect(() => {
    if (fitted.current) return;
    if (points.length > 1) {
      map.fitBounds(L.latLngBounds(points), { padding: [40, 40], maxZoom: 16 });
      fitted.current = true;
    } else if (position) {
      map.setView(position, 16);
      fitted.current = true;
    }
  }, [map, points, position]);

  useEffect(() => {
    if (follow && position && fitted.current) map.panTo(position, { animate: true });
  }, [map, follow, position]);

  return null;
}

/**
 * Live driver map: the trail so far, the start point, and a pulsing marker at
 * the latest fix. `follow` keeps the marker in view as new positions arrive.
 */
export default function LiveMap({ trail = [], position = null, heading = null, follow = true, height = 320, recenterKey = 0 }) {
  const points = useMemo(() => trail.map((p) => [p.lat, p.lng]), [trail]);
  const pos = position ? [position.lat, position.lng] : points[points.length - 1] || null;
  const start = points[0];

  return (
    <div className="relative overflow-hidden rounded-[22px]" style={{ height }}>
      <MapContainer
        key={recenterKey}
        center={pos || INDIA}
        zoom={pos ? 15 : 4}
        scrollWheelZoom
        zoomControl={false}
        attributionControl={false}
        style={{ height: "100%", width: "100%" }}
      >
        <TileLayer url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" maxZoom={19} />
        {points.length > 1 ? (
          <>
            <Polyline positions={points} pathOptions={{ color: "#ffffff", weight: 8, opacity: 0.9 }} />
            <Polyline positions={points} pathOptions={{ color: "#1C1A17", weight: 4.5, opacity: 0.9 }} />
          </>
        ) : null}
        {start && points.length > 1 ? (
          <CircleMarker center={start} radius={6} pathOptions={{ color: "#fff", weight: 2.5, fillColor: "#16A34A", fillOpacity: 1 }} />
        ) : null}
        {pos ? <Marker position={pos} icon={driverIcon(heading)} /> : null}
        <FitView points={points} follow={follow} position={pos} />
      </MapContainer>
      <span className="pointer-events-none absolute bottom-1 right-2 z-[400] text-[9px] text-black/50">© OpenStreetMap</span>
    </div>
  );
}
