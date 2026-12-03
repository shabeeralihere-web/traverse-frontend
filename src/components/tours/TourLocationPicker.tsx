
"use client";

import dynamic from "next/dynamic";
import { useEffect, useState } from "react";
import type { TourLocation } from "@/types/tour.type";

const TourMap = dynamic(() => import("./TourMap"), {
  ssr: false,
  loading: () => (
    <div className="flex h-[320px] items-center justify-center rounded-xl bg-[#f3f7f3] text-sm text-[#718275]">
      Loading map...
    </div>
  ),
});

type SearchResult = {
  place_id: number;
  display_name: string;
  lat: string;
  lon: string;
};

type TourLocationPickerProps = {
  value?: TourLocation;
  onChange: (location: TourLocation | undefined) => void;
  searchContext?: string;
};

const DEFAULT_POSITION: [number, number] = [10.8505, 76.2711];

export default function TourLocationPicker({
  value,
  onChange,
  searchContext = "",
}: TourLocationPickerProps) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<SearchResult[]>([]);
  const [position, setPosition] =
    useState<[number, number]>(
      value
        ? [value.coordinates[1], value.coordinates[0]]
        : DEFAULT_POSITION
    );

  const [isSearching, setIsSearching] = useState(false);
  const [isGettingLocation, setIsGettingLocation] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (value) {
      setPosition([value.coordinates[1], value.coordinates[0]]);
    } else {
      setPosition(DEFAULT_POSITION);
    }
  }, [value]);

  const searchPlaces = async () => {
    const searchText = query.trim();

    if (!searchText) {
      setError("Enter a place name to search.");
      return;
    }

    setIsSearching(true);
    setError("");
    setResults([]);

    try {
      const completeQuery = [searchText, searchContext]
        .filter(Boolean)
        .join(", ");

      const url = new URL(
        "https://nominatim.openstreetmap.org/search"
      );

      url.searchParams.set("format", "jsonv2");
      url.searchParams.set("limit", "5");
      url.searchParams.set("q", completeQuery);

      const response = await fetch(url.toString(), {
        headers: {
          Accept: "application/json",
        },
      });

      if (!response.ok) {
        throw new Error("Place search is temporarily unavailable.");
      }

      const data: SearchResult[] = await response.json();

      if (!data.length) {
        setError("No places found. Try a different search.");
        return;
      }

      setResults(data);
    } catch (searchError) {
      setError(
        searchError instanceof Error
          ? searchError.message
          : "Unable to search for this place."
      );
    } finally {
      setIsSearching(false);
    }
  };

  const selectSearchResult = (result: SearchResult) => {
    const latitude = Number(result.lat);
    const longitude = Number(result.lon);

    if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) {
      setError("This search result has invalid location data.");
      return;
    }

    setPosition([latitude, longitude]);
    setResults([]);
    setQuery(result.display_name);
    setError("");
  };

  const useCurrentLocation = () => {
    if (!navigator.geolocation) {
      setError("Your browser does not support location access.");
      return;
    }

    setIsGettingLocation(true);
    setError("");

    navigator.geolocation.getCurrentPosition(
      (result) => {
        setPosition([
          result.coords.latitude,
          result.coords.longitude,
        ]);
        setQuery("My current location");
        setResults([]);
        setIsGettingLocation(false);
      },
      (locationError) => {
        const message =
          locationError.code === locationError.PERMISSION_DENIED
            ? "Location permission was denied. Allow location access in your browser."
            : locationError.code === locationError.TIMEOUT
              ? "Getting your location took too long. Please try again."
              : "Unable to get your current location.";

        setError(message);
        setIsGettingLocation(false);
      },
      {
        enableHighAccuracy: false,
        timeout: 10000,
        maximumAge: 300000,
      }
    );
  };

  const confirmLocation = () => {
    onChange({
      type: "Point",
      coordinates: [position[1], position[0]],
    });
  };

  const isSelected =
    !!value &&
    value.coordinates[0] === position[1] &&
    value.coordinates[1] === position[0];

  return (
    <div className="space-y-4">
      <div>
        <p className="text-sm font-medium text-[#183E13]">
          Find your tour location
        </p>
        <p className="mt-1 text-xs leading-5 text-[#718275]">
          Search for the place, choose a result, and adjust the pin on
          the map if needed.
        </p>
      </div>

      <div className="flex flex-col gap-2 sm:flex-row">
        <input
          type="text"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault();
              void searchPlaces();
            }
          }}
          placeholder="Search place, landmark or address"
          className="w-full min-w-0 rounded-lg border border-[#dce9df] bg-white px-3.5 py-3 text-sm text-[#183E13] outline-none focus:border-[#245b3b] focus:ring-2 focus:ring-[#245b3b]/10"
        />

        <button
          type="button"
          onClick={() => void searchPlaces()}
          disabled={isSearching}
          className="shrink-0 rounded-lg bg-[#245b3b] px-5 py-3 text-sm font-semibold text-white transition hover:bg-[#203b2a] disabled:cursor-not-allowed disabled:opacity-60"
        >
          {isSearching ? "Searching..." : "Search"}
        </button>
      </div>

      <button
        type="button"
        onClick={useCurrentLocation}
        disabled={isGettingLocation}
        className="rounded-lg border border-[#c9ddce] px-4 py-2.5 text-sm font-medium text-[#245b3b] transition hover:bg-[#f5faf5] disabled:cursor-not-allowed disabled:opacity-60"
      >
        {isGettingLocation
          ? "Getting your location..."
          : "Use my current location"}
      </button>

      {results.length > 0 && (
        <div className="overflow-hidden rounded-lg border border-[#e3ece5] bg-white">
          {results.map((result) => (
            <button
              key={result.place_id}
              type="button"
              onClick={() => selectSearchResult(result)}
              className="block w-full border-b border-[#edf2ee] px-4 py-3 text-left text-sm text-[#183E13] last:border-b-0 hover:bg-[#f5faf5]"
            >
              {result.display_name}
            </button>
          ))}
        </div>
      )}

      {error && (
        <p role="alert" className="text-sm leading-5 text-red-600">
          {error}
        </p>
      )}

      <div className="overflow-hidden rounded-xl border border-[#e3ece5]">
        <TourMap
          position={position}
          onPositionChange={(nextPosition) => {
            setPosition(nextPosition);
            setError("");
          }}
        />
      </div>

      <p className="text-xs leading-5 text-[#718275]">
        Click anywhere on the map or drag the pin to adjust the exact
        location. Map data © OpenStreetMap contributors.
      </p>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm text-[#718275]">
          {value
            ? "A tour location is saved."
            : "Confirm the pin to save this tour location."}
        </p>

        <button
          type="button"
          onClick={confirmLocation}
          disabled={isSelected}
          className="rounded-lg bg-[#245b3b] px-5 py-3 text-sm font-semibold text-white transition hover:bg-[#203b2a] disabled:cursor-not-allowed disabled:opacity-60"
        >
          {isSelected ? "Location confirmed" : "Use this location"}
        </button>
      </div>

      {value && (
        <button
          type="button"
          onClick={() => onChange(undefined)}
          className="text-xs font-medium text-red-600 hover:text-red-800"
        >
          Remove saved map location
        </button>
      )}
    </div>
  );
}
