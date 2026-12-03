
"use client";

import { useEffect } from "react";
import {
  MapContainer,
  Marker,
  TileLayer,
  useMap,
  useMapEvents,
} from "react-leaflet";
import L from "leaflet";
import type { LatLngExpression } from "leaflet";
import "leaflet/dist/leaflet.css";

type TourMapProps = {
  position: [number, number];
  onPositionChange: (position: [number, number]) => void;
};

const markerIcon = L.divIcon({
  className: "tour-location-marker",
  html: `
    <div style="
      width: 30px;
      height: 30px;
      background: #245b3b;
      border: 3px solid white;
      border-radius: 50% 50% 50% 0;
      transform: rotate(-45deg);
      box-shadow: 0 2px 8px rgba(0,0,0,0.3);
    "></div>
  `,
  iconSize: [30, 30],
  iconAnchor: [15, 30],
});

function MapUpdater({ position }: { position: [number, number] }) {
  const map = useMap();

  useEffect(() => {
    map.setView(position, Math.max(map.getZoom(), 14));
  }, [map, position]);

  return null;
}

function MapClickHandler({
  onPositionChange,
}: {
  onPositionChange: (position: [number, number]) => void;
}) {
  useMapEvents({
    click(event) {
      onPositionChange([event.latlng.lat, event.latlng.lng]);
    },
  });

  return null;
}

export default function TourMap({
  position,
  onPositionChange,
}: TourMapProps) {
  const center: LatLngExpression = position;

  return (
    <MapContainer
      center={center}
      zoom={13}
      scrollWheelZoom
      className="z-0 h-[320px] w-full rounded-xl"
    >
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
      />

      <MapUpdater position={position} />

      <MapClickHandler onPositionChange={onPositionChange} />

      <Marker
        position={position}
        icon={markerIcon}
        draggable
        eventHandlers={{
          dragend(event) {
            const marker = event.target;
            const point = marker.getLatLng();

            onPositionChange([point.lat, point.lng]);
          },
        }}
      />
    </MapContainer>
  );
}
