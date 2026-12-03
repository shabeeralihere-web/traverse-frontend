
"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import Image from "next/image";

import {
  ChevronLeft,
  ChevronRight,
  SlidersHorizontal,
  X,
} from "lucide-react";

import { useAppDispatch, useAppSelector } from "@/redux/hooks";
import {
  getPublishedTours,
  getNearbyPublishedTours,
  clearNearbyTours,
} from "@/redux/slices/tourSlice";
import {
  getMySavedTours,
  saveTour,
  removeSavedTour,
  clearSavedTours,
} from "@/redux/slices/savedTourSlice";
import type { Tour } from "@/types/tour.type";

const PAGE_SIZE = 12;

const activities = [
  { value: "adventure", label: "Adventure" },
  { value: "nature", label: "Nature" },
  { value: "culture", label: "Culture" },
  { value: "food", label: "Food" },
  { value: "sightseeing", label: "Sightseeing" },
  { value: "water", label: "Water activities" },
  { value: "wildlife", label: "Wildlife" },
  { value: "other", label: "Other" },
];

interface Filters {
  search: string;
  destination: string;
  activityType: string;
  date: string;
  currency: string;
  minPrice: string;
  maxPrice: string;
  minDuration: string;
  maxDuration: string;
  sort: string;
}

const initialFilters: Filters = {
  search: "",
  destination: "",
  activityType: "",
  date: "",
  currency: "INR",
  minPrice: "",
  maxPrice: "",
  minDuration: "",
  maxDuration: "",
  sort: "newest",
};

function formatPrice(
  amount: number,
  currency: Tour["price"]["currency"]
) {
  try {
    return new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency,
      maximumFractionDigits: 0,
    }).format(amount);
  } catch {
    return `${currency} ${amount.toLocaleString("en-IN")}`;
  }
}

function formatActivityType(activityType: Tour["activityType"]) {
  return activityType.charAt(0).toUpperCase() + activityType.slice(1);
}

function getPageNumbers(currentPage: number, totalPages: number) {
  const start = Math.max(1, currentPage - 2);
  const end = Math.min(totalPages, currentPage + 2);

  return Array.from(
    { length: end - start + 1 },
    (_, index) => start + index
  );
}

function FilterLabel({ children }: { children: React.ReactNode }) {
  return (
    <label className="mb-2 block text-xs font-semibold text-[#304b39]">
      {children}
    </label>
  );
}

const inputClass =
  "h-11 w-full rounded-xl border border-gray-200 bg-white px-3 text-sm text-gray-700 outline-none transition placeholder:text-gray-400 focus:border-[#477b5b] focus:ring-2 focus:ring-[#477b5b]/10";

const selectClass =
  "h-11 w-full rounded-xl border border-gray-200 bg-white px-3 text-sm text-gray-700 outline-none transition focus:border-[#477b5b] focus:ring-2 focus:ring-[#477b5b]/10";

export default function ToursPage() {
  const dispatch = useAppDispatch();

  const {
    publicTours,
    nearbyTours,
    isLoadingTours,
    isLoadingNearbyTours,
    error,
    nearbyError,
    pagination,
    nearbyPagination,
    totalCount,
  } = useAppSelector((state) => state.tours);

  const {
    savedTours,
    error: savedTourError,
  } = useAppSelector((state) => state.savedTours);

  const {
    user,
    isAuthenticated,
    initialized,
  } = useAppSelector((state) => state.auth);

  const isTraveler =
    initialized &&
    isAuthenticated &&
    user?.role === "traveler";

  const [filters, setFilters] = useState<Filters>(initialFilters);
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [page, setPage] = useState(1);
  const [showFilters, setShowFilters] = useState(false);

  const [isMobile, setIsMobile] = useState(false);
  const [mobilePage, setMobilePage] = useState(1);
  const [mobileTours, setMobileTours] = useState<Tour[]>([]);

  const [isNearbyMode, setIsNearbyMode] = useState(false);
  const [nearbyPage, setNearbyPage] = useState(1);
  const [userCoordinates, setUserCoordinates] = useState<{
    latitude: number;
    longitude: number;
  } | null>(null);
  const [isGettingLocation, setIsGettingLocation] = useState(false);
  const [locationError, setLocationError] = useState("");

  const requestedPageRef = useRef<number | null>(null);
  const wasLoadingRef = useRef(false);
  const loadedMobilePageRef = useRef<number | null>(null);

  const [saveModal, setSaveModal] = useState<
    "guest" | "restricted" | null
  >(null);

  const [pendingTourId, setPendingTourId] = useState<string | null>(null);
  const [saveMessage, setSaveMessage] = useState("");

  const closeFilters = () => {
    setShowFilters(false);
  };

  // Prevent background scrolling while the filter drawer is open.
  useEffect(() => {
    if (!showFilters) return;

    const previousOverflow = document.body.style.overflow;

    document.body.style.overflow = "hidden";

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setShowFilters(false);
      }
    };

    window.addEventListener("keydown", handleKeyDown);

    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [showFilters]);

  const displayedTours = isNearbyMode
    ? nearbyTours
    : isMobile
      ? mobileTours
      : publicTours;

  const activePagination = isNearbyMode
    ? nearbyPagination
    : pagination;

  const activeTotalCount = isNearbyMode
    ? nearbyPagination?.totalCount ?? 0
    : totalCount;

  const isLoadingResults = isNearbyMode
    ? isLoadingNearbyTours
    : isLoadingTours;

  const activeError = isNearbyMode ? nearbyError : error;

  const activePage = isNearbyMode
    ? nearbyPage
    : isMobile
      ? mobilePage
      : page;

  const isTourSaved = (tourId: string) =>
    savedTours.some((tour) => tour._id === tourId);

  useEffect(() => {
    const mediaQuery = window.matchMedia("(max-width: 639px)");

    const handleScreenChange = () => {
      setIsMobile(mediaQuery.matches);
    };

    handleScreenChange();

    mediaQuery.addEventListener("change", handleScreenChange);

    return () => {
      mediaQuery.removeEventListener("change", handleScreenChange);
    };
  }, []);

  useEffect(() => {
    if (!initialized) return;

    if (isAuthenticated && user?.role === "traveler") {
      dispatch(getMySavedTours());
    } else {
      dispatch(clearSavedTours());
    }
  }, [dispatch, initialized, isAuthenticated, user?.role]);

  useEffect(() => {
    const timeout = window.setTimeout(() => {
      setDebouncedSearch(filters.search.trim());
    }, 350);

    return () => window.clearTimeout(timeout);
  }, [filters.search]);

  useEffect(() => {
    if (isNearbyMode) return;

    const requestPage = isMobile ? mobilePage : page;

    requestedPageRef.current = requestPage;

    const request = dispatch(
      getPublishedTours({
        search: debouncedSearch || undefined,
        destination: filters.destination.trim() || undefined,
        activityType: filters.activityType || undefined,
        date: filters.date || undefined,
        currency: "INR",
        minPrice: filters.minPrice || undefined,
        maxPrice: filters.maxPrice || undefined,
        minDuration: filters.minDuration || undefined,
        maxDuration: filters.maxDuration || undefined,
        sort: filters.sort,
        page: requestPage,
        limit: PAGE_SIZE,
      })
    );

    return () => {
      request.abort();
    };
  }, [
    dispatch,
    isNearbyMode,
    isMobile,
    mobilePage,
    page,
    debouncedSearch,
    filters.destination,
    filters.activityType,
    filters.date,
    filters.minPrice,
    filters.maxPrice,
    filters.minDuration,
    filters.maxDuration,
    filters.sort,
  ]);

  useEffect(() => {
    if (isNearbyMode) {
      wasLoadingRef.current = false;
      return;
    }

    if (isLoadingTours) {
      wasLoadingRef.current = true;
      return;
    }

    if (!wasLoadingRef.current) return;

    wasLoadingRef.current = false;

    if (error || !isMobile) return;

    const completedPage = requestedPageRef.current;

    if (
      completedPage === null ||
      loadedMobilePageRef.current === completedPage
    ) {
      return;
    }

    setMobileTours((previousTours) => {
      if (completedPage === 1) {
        return publicTours;
      }

      const existingIds = new Set(
        previousTours.map((tour) => tour._id)
      );

      const newTours = publicTours.filter(
        (tour) => !existingIds.has(tour._id)
      );

      return [...previousTours, ...newTours];
    });

    loadedMobilePageRef.current = completedPage;
  }, [publicTours, isLoadingTours, error, isMobile, isNearbyMode]);

  const resetMobileResults = () => {
    setMobilePage(1);
    setMobileTours([]);
    loadedMobilePageRef.current = null;
  };

  const clearNearbySearch = () => {
    setIsNearbyMode(false);
    setUserCoordinates(null);
    setNearbyPage(1);
    setMobileTours([]);
    setMobilePage(1);
    setPage(1);
    loadedMobilePageRef.current = null;
    wasLoadingRef.current = false;
    setLocationError("");
    setIsGettingLocation(false);
    dispatch(clearNearbyTours());
  };

  const handleUseCurrentLocation = () => {
    if (!navigator.geolocation) {
      setLocationError(
        "Your browser does not support location access."
      );
      return;
    }

    setIsGettingLocation(true);
    setLocationError("");

    navigator.geolocation.getCurrentPosition(
      (position) => {
        const coordinates = {
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
        };

        setUserCoordinates(coordinates);
        setIsNearbyMode(true);
        setNearbyPage(1);
        setMobileTours([]);
        dispatch(clearNearbyTours());

        dispatch(
          getNearbyPublishedTours({
            ...coordinates,
            page: 1,
            limit: PAGE_SIZE,
          })
        );

        setIsGettingLocation(false);
      },
      (locationError) => {
        setIsGettingLocation(false);

        if (locationError.code === 1) {
          setLocationError(
            "Location permission was denied. Allow location access in your browser and try again."
          );
        } else if (locationError.code === 2) {
          setLocationError(
            "Your current location is unavailable. Please check your device location settings."
          );
        } else if (locationError.code === 3) {
          setLocationError(
            "Location request timed out. Please try again."
          );
        } else {
          setLocationError(
            "Unable to get your current location. Please try again."
          );
        }
      },
      {
        enableHighAccuracy: false,
        timeout: 15000,
        maximumAge: 300000,
      }
    );
  };

  const updateFilter = (key: keyof Filters, value: string) => {
    if (isNearbyMode) {
      clearNearbySearch();
    }

    setFilters((current) => ({
      ...current,
      [key]: value,
    }));

    setPage(1);
    resetMobileResults();
  };

  const clearFilters = () => {
    if (isNearbyMode) {
      clearNearbySearch();
    }

    setFilters(initialFilters);
    setDebouncedSearch("");
    setPage(1);
    resetMobileResults();
  };

  const hasActiveFilters =
    filters.search.trim() !== "" ||
    filters.destination.trim() !== "" ||
    filters.activityType !== "" ||
    filters.date !== "" ||
    filters.minPrice !== "" ||
    filters.maxPrice !== "" ||
    filters.minDuration !== "" ||
    filters.maxDuration !== "" ||
    filters.sort !== "newest";

  const pageNumbers = useMemo(
    () =>
      getPageNumbers(
        pagination?.currentPage ?? page,
        pagination?.totalPages ?? 0
      ),
    [pagination, page]
  );

  const showingFrom =
    totalCount === 0 ? 0 : (page - 1) * PAGE_SIZE + 1;

  const showingTo = Math.min(page * PAGE_SIZE, totalCount);

  const handleRetry = () => {
    if (isNearbyMode && userCoordinates) {
      dispatch(
        getNearbyPublishedTours({
          ...userCoordinates,
          page: nearbyPage,
          limit: PAGE_SIZE,
        })
      );
      return;
    }

    const requestPage = isMobile ? mobilePage : page;

    requestedPageRef.current = requestPage;

    dispatch(
      getPublishedTours({
        page: requestPage,
        limit: PAGE_SIZE,
        search: debouncedSearch || undefined,
        destination: filters.destination || undefined,
        activityType: filters.activityType || undefined,
        date: filters.date || undefined,
        currency: "INR",
        minPrice: filters.minPrice || undefined,
        maxPrice: filters.maxPrice || undefined,
        minDuration: filters.minDuration || undefined,
        maxDuration: filters.maxDuration || undefined,
        sort: filters.sort,
      })
    );
  };

  const handleLoadMore = async () => {
    if (isNearbyMode) {
      if (!userCoordinates || isLoadingNearbyTours) return;
      if (!nearbyPagination?.hasNextPage) return;

      const nextPage = nearbyPage + 1;

      try {
        await dispatch(
          getNearbyPublishedTours({
            ...userCoordinates,
            page: nextPage,
            limit: PAGE_SIZE,
          })
        ).unwrap();

        setNearbyPage(nextPage);
      } catch {
        return;
      }

      return;
    }

    if (isLoadingTours || !pagination?.hasNextPage) return;

    setMobilePage((current) => current + 1);
  };

  const handleSaveClick = async (tour: Tour) => {
    setSaveMessage("");

    if (!initialized) return;

    if (!isAuthenticated) {
      setSaveModal("guest");
      return;
    }

    if (user?.role !== "traveler") {
      setSaveModal("restricted");
      return;
    }

    if (pendingTourId) return;

    setPendingTourId(tour._id);

    try {
      if (isTourSaved(tour._id)) {
        await dispatch(removeSavedTour(tour._id)).unwrap();
        setSaveMessage("Tour removed from your saved tours.");
      } else {
        await dispatch(saveTour(tour._id)).unwrap();
        setSaveMessage("Tour saved successfully.");
      }
    } catch (error) {
      setSaveMessage(
        typeof error === "string"
          ? error
          : "Unable to update your saved tours. Please try again."
      );
    } finally {
      setPendingTourId(null);
    }
  };

  return (
    <main className="min-h-screen bg-white">
      <section className="border-b border-gray-100 bg-[#f8faf8]">
        <div className="mx-auto max-w-7xl px-4 pb-8 pt-10 sm:px-6 sm:pb-10 sm:pt-12 lg:px-8">
          <div className="mb-7">
            <p className="mb-3 text-xs font-bold uppercase tracking-[0.2em] text-[#477b5b]">
              Explore Traverse
            </p>

            <h1 className="text-3xl font-semibold tracking-tight text-[#172d20] sm:text-4xl">
              Find your next experience.
            </h1>

            <p className="mt-3 max-w-xl text-sm leading-6 text-gray-500 sm:text-base">
              Discover places, experiences and adventures worth remembering.
            </p>
          </div>

          <div className="hidden flex-col gap-3 rounded-2xl border border-gray-200 bg-white p-3 shadow-sm sm:flex sm:flex-row sm:items-center sm:rounded-full sm:py-2 sm:pl-6 sm:pr-2">
            <div className="min-w-0 flex-1">
              <label
                htmlFor="tour-search"
                className="mb-1 block text-xs font-bold text-[#203b2a]"
              >
                Search experiences
              </label>

              <input
                id="tour-search"
                type="search"
                value={filters.search}
                onChange={(event) =>
                  updateFilter("search", event.target.value)
                }
                placeholder="Try gunnar, kayaking, trekking..."
                className="w-full border-0 bg-transparent text-sm text-gray-800 outline-none placeholder:text-gray-400 focus:ring-0"
              />
            </div>

            <div className="hidden h-9 w-px bg-gray-200 sm:block" />

            <div className="flex items-center justify-between gap-2 sm:justify-start">
              <p className="text-xs text-gray-500">
                {(isNearbyMode ? activeTotalCount : totalCount).toLocaleString("en-IN")} experiences
              </p>

              <button
                type="button"
                onClick={handleUseCurrentLocation}
                disabled={isGettingLocation}
                className="flex h-10 shrink-0 items-center gap-2 rounded-full border border-[#245b3b] px-4 text-sm font-semibold text-[#245b3b] transition hover:bg-[#edf5ef] disabled:cursor-not-allowed disabled:opacity-60"
              >
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  className="h-4 w-4"
                  aria-hidden="true"
                >
                  <circle cx="12" cy="12" r="3" />
                  <path d="M12 2v3m0 14v3M2 12h3m14 0h3" />
                  <circle cx="12" cy="12" r="8" />
                </svg>
                {isGettingLocation ? "Locating..." : "Near me"}
              </button>

              <button
                type="button"
                onClick={() => setShowFilters(true)}
                className="flex h-10 items-center gap-2 rounded-full bg-[#245b3b] px-5 text-sm font-semibold text-white transition hover:bg-[#19452d]"
                aria-expanded={showFilters}
                aria-controls="tour-filter-drawer"
              >
                <SlidersHorizontal size={16} />
                Filters
              </button>
            </div>
          </div>
        </div>
      </section>

      <div className="sticky top-0 z-[999] border-b border-gray-100 bg-white/95 px-4 py-2.5 shadow-sm backdrop-blur-md sm:hidden">
        <div className="flex h-11 items-center gap-2 rounded-full border border-gray-200 bg-[#f8faf8] px-3">
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            className="h-4 w-4 shrink-0 text-gray-400"
            aria-hidden="true"
          >
            <circle cx="11" cy="11" r="7" />
            <path d="m20 20-4-4" />
          </svg>

          <input
            id="tour-search-mobile"
            type="search"
            value={filters.search}
            onChange={(event) =>
              updateFilter("search", event.target.value)
            }
            placeholder="Search experiences..."
            aria-label="Search experiences"
            className="min-w-0 flex-1 border-0 bg-transparent text-sm text-[#203b2a] outline-none placeholder:text-gray-400 focus:ring-0"
          />

          <button
            type="button"
            onClick={handleUseCurrentLocation}
            disabled={isGettingLocation}
            aria-label="Find experiences near my current location"
            title="Find experiences near me"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[#245b3b] text-[#245b3b] transition hover:bg-[#edf5ef] disabled:cursor-not-allowed disabled:opacity-60"
          >
            {isGettingLocation ? (
              <svg
                className="h-4 w-4 animate-spin"
                viewBox="0 0 24 24"
                fill="none"
                aria-hidden="true"
              >
                <circle
                  cx="12"
                  cy="12"
                  r="9"
                  stroke="currentColor"
                  strokeWidth="3"
                  className="opacity-25"
                />
                <path
                  d="M21 12a9 9 0 0 0-9-9"
                  stroke="currentColor"
                  strokeWidth="3"
                  strokeLinecap="round"
                />
              </svg>
            ) : (
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                className="h-4 w-4"
                aria-hidden="true"
              >
                <circle cx="12" cy="12" r="3" />
                <path d="M12 2v3m0 14v3M2 12h3m14 0h3" />
                <circle cx="12" cy="12" r="8" />
              </svg>
            )}
          </button>

          <button
            type="button"
            onClick={() => setShowFilters(true)}
            aria-expanded={showFilters}
            aria-controls="tour-filter-drawer"
            className="flex h-9 shrink-0 items-center gap-1.5 rounded-full bg-[#245b3b] px-3.5 text-xs font-semibold text-white transition hover:bg-[#19452d]"
          >
            <SlidersHorizontal size={14} />
            Filters
          </button>
        </div>
      </div>

      {/* Right-side filter drawer */}
      {showFilters && (
        <div
          className="fixed inset-0 z-[1000] bg-black/40 backdrop-blur-[2px]"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) {
              closeFilters();
            }
          }}
        >
          <aside
            id="tour-filter-drawer"
            role="dialog"
            aria-modal="true"
            aria-labelledby="tour-filter-title"
            className="absolute right-0 top-0 flex h-full w-full max-w-[480px] flex-col bg-white shadow-2xl"
            onMouseDown={(event) => event.stopPropagation()}
          >
            {/* Drawer header */}
            <div className="sticky top-0 z-10 border-b border-gray-100 bg-white px-5 py-4 sm:px-6">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <h2
                    id="tour-filter-title"
                    className="text-xl font-semibold text-[#203b2a]"
                  >
                    Filters
                  </h2>

                  <p className="mt-1 text-sm text-gray-500">
                    {isLoadingResults
                      ? "Updating experiences..."
                      : `${activeTotalCount.toLocaleString("en-IN")} experiences found`}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={closeFilters}
                  aria-label="Close filters"
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-gray-500 transition hover:bg-gray-100 hover:text-[#203b2a]"
                >
                  <X size={20} />
                </button>
              </div>
            </div>

            {/* Drawer filter fields */}
            <div className="flex-1 overflow-y-auto px-5 py-5 sm:px-6">
              <div className="space-y-6">
                <div>
                  <FilterLabel>Destination</FilterLabel>
                  <input
                    type="text"
                    value={filters.destination}
                    onChange={(event) =>
                      updateFilter("destination", event.target.value)
                    }
                    placeholder="City, state or country"
                    className={inputClass}
                  />
                </div>

                <div>
                  <FilterLabel>Activity type</FilterLabel>
                  <select
                    value={filters.activityType}
                    onChange={(event) =>
                      updateFilter("activityType", event.target.value)
                    }
                    className={selectClass}
                  >
                    <option value="">All activities</option>
                    {activities.map((activity) => (
                      <option key={activity.value} value={activity.value}>
                        {activity.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <FilterLabel>Available date</FilterLabel>
                  <input
                    type="date"
                    min={new Date().toISOString().slice(0, 10)}
                    value={filters.date}
                    onChange={(event) =>
                      updateFilter("date", event.target.value)
                    }
                    className={inputClass}
                  />
                </div>

                <div>
                  <FilterLabel>Sort experiences</FilterLabel>
                  <select
                    value={filters.sort}
                    onChange={(event) =>
                      updateFilter("sort", event.target.value)
                    }
                    className={selectClass}
                  >
                    <option value="newest">Recently added</option>
                    <option value="oldest">Oldest first</option>
                    <option value="duration-short">Shortest duration</option>
                    <option value="duration-long">Longest duration</option>
                    <option value="price-low">Price: low to high</option>
                    <option value="price-high">Price: high to low</option>
                  </select>
                </div>

                <div>
                  <FilterLabel>Price range (₹)</FilterLabel>
                  <div className="grid grid-cols-2 gap-3">
                    <input
                      type="number"
                      min="0"
                      value={filters.minPrice}
                      onChange={(event) =>
                        updateFilter("minPrice", event.target.value)
                      }
                      placeholder="Minimum ₹"
                      className={inputClass}
                    />

                    <input
                      type="number"
                      min="0"
                      value={filters.maxPrice}
                      onChange={(event) =>
                        updateFilter("maxPrice", event.target.value)
                      }
                      placeholder="Maximum ₹"
                      className={inputClass}
                    />
                  </div>
                </div>

                <div>
                  <FilterLabel>Duration (hours)</FilterLabel>
                  <div className="grid grid-cols-2 gap-3">
                    <input
                      type="number"
                      min="0.5"
                      max="720"
                      step="0.5"
                      value={filters.minDuration}
                      onChange={(event) =>
                        updateFilter("minDuration", event.target.value)
                      }
                      placeholder="Minimum"
                      className={inputClass}
                    />

                    <input
                      type="number"
                      min="0.5"
                      max="720"
                      step="0.5"
                      value={filters.maxDuration}
                      onChange={(event) =>
                        updateFilter("maxDuration", event.target.value)
                      }
                      placeholder="Maximum"
                      className={inputClass}
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* Drawer footer */}
            <div className="sticky bottom-0 border-t border-gray-100 bg-white px-5 py-4 sm:px-6">
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={clearFilters}
                  disabled={!hasActiveFilters}
                  className="flex-1 rounded-lg border border-gray-300 px-4 py-3 text-sm font-semibold text-gray-700 transition hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  Clear all
                </button>

                <button
                  type="button"
                  onClick={closeFilters}
                  className="flex-1 rounded-lg bg-[#245b3b] px-4 py-3 text-sm font-semibold text-white transition hover:bg-[#203b2a]"
                >
                  Show {activeTotalCount.toLocaleString("en-IN")} experiences
                </button>
              </div>
            </div>
          </aside>
        </div>
      )}

      <section className="mx-auto max-w-7xl px-4 py-8 sm:px-6 sm:py-10 lg:px-8">
        <div className="mb-6 flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h2 className="text-xl font-semibold tracking-tight text-[#203b2a] sm:text-2xl">
              Explore experiences
            </h2>

            {!isLoadingResults && !activeError && (
              <p className="mt-1 text-sm text-gray-500">
                {activeTotalCount === 0
                  ? "No experiences available"
                  : isNearbyMode
                    ? `Showing ${displayedTours.length} of ${activeTotalCount.toLocaleString("en-IN")} nearby experiences`
                    : isMobile
                      ? `Showing ${mobileTours.length} of ${totalCount.toLocaleString("en-IN")} experiences`
                      : `Showing ${showingFrom}–${showingTo} of ${totalCount.toLocaleString("en-IN")} experiences`}
              </p>
            )}
          </div>
        </div>

        {locationError && (
          <p
            role="alert"
            className="mb-5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800"
          >
            {locationError}
          </p>
        )}

        {isNearbyMode && (
          <div className="mb-6 flex flex-col gap-3 rounded-xl border border-[#dce9df] bg-[#f5f9f6] px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-sm font-semibold text-[#203b2a]">
                Experiences near your current location
              </p>
              <p className="mt-1 text-xs text-gray-500">
                Results are ordered from nearest to farthest.
              </p>
            </div>

            <button
              type="button"
              onClick={clearNearbySearch}
              className="self-start text-sm font-semibold text-[#245b3b] underline underline-offset-4 hover:text-[#173f29] sm:self-auto"
            >
              Clear location
            </button>
          </div>
        )}

        {saveMessage && (
          <p
            role="status"
            className="mb-5 rounded-xl bg-[#edf5ef] px-4 py-3 text-sm text-[#245b3b]"
          >
            {saveMessage}
          </p>
        )}

        {savedTourError && (
          <p role="alert" className="mb-5 text-sm text-red-600">
            {savedTourError}
          </p>
        )}

        {isLoadingResults && displayedTours.length === 0 && (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-2 sm:gap-6 lg:grid-cols-3 xl:grid-cols-4">
            {Array.from({ length: 8 }).map((_, index) => (
              <div key={index} className="animate-pulse">
                <div className="aspect-[4/3] rounded-xl bg-gray-100 sm:rounded-2xl" />
                <div className="mt-3 h-3 w-3/4 rounded bg-gray-100 sm:mt-4 sm:h-4" />
                <div className="mt-2 h-3 w-1/2 rounded bg-gray-100 sm:mt-3" />
                <div className="mt-2 hidden h-3 w-full rounded bg-gray-100 sm:mt-3 sm:block" />
              </div>
            ))}
          </div>
        )}

        {!isLoadingResults &&
          activeError &&
          displayedTours.length === 0 && (
            <div className="rounded-2xl border border-red-100 bg-red-50 p-6 text-center">
              <h3 className="font-semibold text-red-800">
                Unable to load experiences
              </h3>

              <p className="mt-2 text-sm text-red-700">
                {activeError}
              </p>

              <button
                type="button"
                onClick={handleRetry}
                className="mt-4 rounded-full bg-[#245b3b] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#19452d]"
              >
                Try again
              </button>
            </div>
          )}

        {!isLoadingResults &&
          !activeError &&
          displayedTours.length === 0 && (
            <div className="rounded-2xl border border-gray-100 bg-[#f9faf9] px-5 py-16 text-center sm:py-20">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[#eaf2ec] text-[#245b3b]">
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.7"
                  className="h-6 w-6"
                  aria-hidden="true"
                >
                  <circle cx="11" cy="11" r="7" />
                  <path d="m20 20-4-4" />
                </svg>
              </div>

              <h3 className="mt-4 text-lg font-semibold text-[#203b2a]">
                No experiences found
              </h3>

              <p className="mx-auto mt-2 max-w-sm text-sm leading-6 text-gray-500">
                {isNearbyMode
                  ? "No experiences with a saved location were found. Try normal search to explore more experiences."
                  : "Try another destination or change your filters to discover more experiences."}
              </p>

              <button
                type="button"
                onClick={isNearbyMode ? clearNearbySearch : clearFilters}
                className="mt-5 rounded-full bg-[#245b3b] px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-[#19452d]"
              >
                {isNearbyMode ? "Back to all experiences" : "Clear filters"}
              </button>
            </div>
          )}

        {!activeError && displayedTours.length > 0 && (
          <>
            <div className="grid grid-cols-2 gap-x-3 gap-y-6 sm:grid-cols-2 sm:gap-x-6 sm:gap-y-9 lg:grid-cols-3 xl:grid-cols-4">
              {displayedTours.map((tour) => {
                const isSaved = isTourSaved(tour._id);
                const isPending = pendingTourId === tour._id;

                return (
                  <article key={tour._id} className="group min-w-0">
                    <div className="relative aspect-[4/3] overflow-hidden rounded-xl bg-gray-100 sm:rounded-2xl">
                      <Link
                        href={`/tours/${tour._id}`}
                        className="absolute inset-0"
                        aria-label={`View ${tour.title}`}
                      >
                        {tour.photos?.length > 0 ? (
                          <Image
                            src={tour.photos[0].url}
                            alt={tour.photos[0].alt || tour.title}
                            fill
                            unoptimized
                            sizes="(max-width: 640px) 50vw, (max-width: 1024px) 50vw, 25vw"
                            className="object-cover transition duration-500 group-hover:scale-105"
                          />
                        ) : (
                          <div className="flex h-full items-center justify-center text-xs text-gray-400 sm:text-sm">
                            No image available
                          </div>
                        )}

                        <span className="absolute left-2 top-2 rounded-full bg-white/95 px-2 py-1 text-[9px] font-semibold text-[#245b3b] shadow-sm sm:left-3 sm:top-3 sm:px-3 sm:py-1.5 sm:text-xs">
                          {formatActivityType(tour.activityType)}
                        </span>
                      </Link>

                      <button
                        type="button"
                        onClick={() => handleSaveClick(tour)}
                        disabled={
                          !initialized ||
                          isPending ||
                          pendingTourId !== null
                        }
                        aria-label={
                          isSaved ? "Remove from saved tours" : "Save tour"
                        }
                        aria-pressed={isSaved}
                        title={
                          isSaved
                            ? "Remove from saved tours"
                            : "Save this tour"
                        }
                        className="absolute right-2 top-2 z-10 flex h-8 w-8 items-center justify-center rounded-full bg-white/95 text-gray-600 shadow-md transition hover:scale-110 hover:text-red-500 disabled:cursor-not-allowed disabled:opacity-60 sm:right-3 sm:top-3 sm:h-10 sm:w-10"
                      >
                        {isPending ? (
                          <svg
                            className="h-4 w-4 animate-spin sm:h-5 sm:w-5"
                            viewBox="0 0 24 24"
                            fill="none"
                            aria-hidden="true"
                          >
                            <circle
                              cx="12"
                              cy="12"
                              r="9"
                              stroke="currentColor"
                              strokeWidth="3"
                              className="opacity-25"
                            />
                            <path
                              d="M21 12a9 9 0 0 0-9-9"
                              stroke="currentColor"
                              strokeWidth="3"
                              strokeLinecap="round"
                            />
                          </svg>
                        ) : (
                          <svg
                            viewBox="0 0 24 24"
                            className="h-4 w-4 sm:h-5 sm:w-5"
                            fill={isSaved ? "currentColor" : "none"}
                            stroke="currentColor"
                            strokeWidth="1.8"
                            aria-hidden="true"
                          >
                            <path
                              d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8l1.1 1.1L12 21l7.8-7.5 1.1-1.1a5.5 5.5 0 0 0-.1-7.8Z"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                            />
                          </svg>
                        )}
                      </button>
                    </div>

                    <Link
                      href={`/tours/${tour._id}`}
                      className="block pt-2.5 sm:pt-4"
                    >
                      <div className="flex items-start justify-between gap-1.5 sm:gap-3">
                        <h3 className="line-clamp-2 text-xs font-semibold leading-4 text-[#203b2a] transition group-hover:text-[#477b5b] sm:line-clamp-1 sm:text-[15px] sm:leading-normal">
                          {tour.title}
                        </h3>

                        <span className="shrink-0 text-[10px] font-medium text-gray-700 sm:text-sm">
                          {tour.durationHours}h
                        </span>
                      </div>

                      <p className="mt-1 line-clamp-1 text-[10px] text-gray-500 sm:text-sm">
                        {tour.destination.city}
                        {tour.destination.state
                          ? `, ${tour.destination.state}`
                          : ""}
                      </p>

                     {isNearbyMode &&
  "distanceKm" in tour &&
  typeof tour.distanceKm === "number" && (
    <p className="mt-1 text-[10px] font-semibold text-[#477b5b] sm:text-xs">
      {tour.distanceKm.toFixed(2)} km away
    </p>
  )}

                      <p className="mt-2 hidden line-clamp-2 text-sm leading-5 text-gray-500 sm:block">
                        {tour.description}
                      </p>

                      <p className="mt-2 text-xs text-[#203b2a] sm:mt-3 sm:text-sm">
                        <span className="font-bold">
                          {formatPrice(
                            tour.price.amount,
                            tour.price.currency
                          )}
                        </span>
                        <span className="text-gray-500"> / person</span>
                      </p>
                    </Link>
                  </article>
                );
              })}
            </div>

            {activePagination?.hasNextPage &&
              (isNearbyMode || isMobile) && (
                <div className="mt-8 flex flex-col items-center border-t border-gray-100 pt-6">
                  <p className="mb-3 text-xs text-gray-500">
                    Showing {displayedTours.length} of{" "}
                    {activeTotalCount.toLocaleString("en-IN")} experiences
                  </p>

                  <button
                    type="button"
                    disabled={isLoadingResults}
                    onClick={handleLoadMore}
                    className="flex h-11 min-w-40 items-center justify-center gap-2 rounded-full border border-[#245b3b] px-6 text-sm font-semibold text-[#245b3b] transition hover:bg-[#edf5ef] disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {isLoadingResults ? (
                      <>
                        <svg
                          className="h-4 w-4 animate-spin"
                          viewBox="0 0 24 24"
                          fill="none"
                          aria-hidden="true"
                        >
                          <circle
                            cx="12"
                            cy="12"
                            r="9"
                            stroke="currentColor"
                            strokeWidth="3"
                            className="opacity-25"
                          />
                          <path
                            d="M21 12a9 9 0 0 0-9-9"
                            stroke="currentColor"
                            strokeWidth="3"
                            strokeLinecap="round"
                          />
                        </svg>
                        Loading...
                      </>
                    ) : (
                      <>
                        Load More
                        <ChevronRight size={16} />
                      </>
                    )}
                  </button>
                </div>
              )}

            {!isNearbyMode &&
              !isMobile &&
              pagination &&
              pagination.totalPages > 1 && (
                <nav
                  aria-label="Tour results pages"
                  className="mt-12 hidden flex-col items-center justify-between gap-4 border-t border-gray-100 pt-6 sm:flex sm:flex-row"
                >
                  <p className="text-sm text-gray-500">
                    Page{" "}
                    <span className="font-semibold text-gray-800">
                      {pagination.currentPage}
                    </span>{" "}
                    of{" "}
                    <span className="font-semibold text-gray-800">
                      {pagination.totalPages}
                    </span>
                  </p>

                  <div className="flex flex-wrap items-center justify-center gap-2">
                    <button
                      type="button"
                      disabled={!pagination.hasPreviousPage || isLoadingTours}
                      onClick={() =>
                        setPage((current) => Math.max(1, current - 1))
                      }
                      aria-label="Previous page"
                      className="inline-flex h-10 items-center justify-center gap-2 px-2 text-gray-600 transition hover:text-[#245b3b] disabled:cursor-not-allowed disabled:opacity-30"
                    >
                      <ChevronLeft size={22} strokeWidth={2.8} />
                      <span className="hidden sm:inline">Previous</span>
                    </button>

                    {pageNumbers[0] > 1 && (
                      <>
                        <button
                          type="button"
                          onClick={() => setPage(1)}
                          className="h-10 min-w-10 rounded-xl border border-gray-200 px-3 text-sm text-gray-700 hover:border-[#477b5b]"
                        >
                          1
                        </button>

                        {pageNumbers[0] > 2 && (
                          <span className="px-1 text-gray-400">…</span>
                        )}
                      </>
                    )}

                    {pageNumbers.map((pageNumber) => (
                      <button
                        key={pageNumber}
                        type="button"
                        aria-current={
                          pageNumber === pagination.currentPage
                            ? "page"
                            : undefined
                        }
                        onClick={() => setPage(pageNumber)}
                        className={`h-10 min-w-10 rounded-xl px-3 text-sm font-semibold transition ${
                          pageNumber === pagination.currentPage
                            ? "bg-[#245b3b] text-white"
                            : "border border-gray-200 text-gray-700 hover:border-[#477b5b] hover:text-[#245b3b]"
                        }`}
                      >
                        {pageNumber}
                      </button>
                    ))}

                    {pageNumbers[pageNumbers.length - 1] <
                      pagination.totalPages && (
                      <>
                        {pageNumbers[pageNumbers.length - 1] <
                          pagination.totalPages - 1 && (
                          <span className="px-1 text-gray-400">…</span>
                        )}

                        <button
                          type="button"
                          onClick={() => setPage(pagination.totalPages)}
                          className="h-10 min-w-10 rounded-xl border border-gray-200 px-3 text-sm text-gray-700 hover:border-[#477b5b]"
                        >
                          {pagination.totalPages}
                        </button>
                      </>
                    )}

                    <button
                      type="button"
                      disabled={!pagination.hasNextPage || isLoadingTours}
                      onClick={() =>
                        setPage((current) => current + 1)
                      }
                      aria-label="Next page"
                      className="inline-flex h-10 items-center justify-center gap-2 px-2 text-gray-600 transition hover:text-[#245b3b] disabled:cursor-not-allowed disabled:opacity-30"
                    >
                      <span className="hidden sm:inline">Next</span>
                      <ChevronRight size={22} strokeWidth={2.8} />
                    </button>
                  </div>
                </nav>
              )}
          </>
        )}
      </section>

      {saveModal && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center bg-black/50 px-4 py-6"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) {
              setSaveModal(null);
            }
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="save-modal-title"
            className="relative w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl sm:p-8"
          >
            <button
              type="button"
              onClick={() => setSaveModal(null)}
              aria-label="Close dialog"
              className="absolute right-4 top-4 flex h-9 w-9 items-center justify-center rounded-full text-gray-500 transition hover:bg-gray-100 hover:text-gray-800"
            >
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                className="h-5 w-5"
                aria-hidden="true"
              >
                <path d="m18 6-12 12M6 6l12 12" />
              </svg>
            </button>

            <div className="mb-5 flex h-12 w-12 items-center justify-center rounded-full bg-[#edf5ef] text-[#245b3b]">
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                className="h-6 w-6"
                aria-hidden="true"
              >
                <path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8l1.1 1.1L12 21l7.8-7.5 1.1-1.1a5.5 5.5 0 0 0-.1-7.8Z" />
              </svg>
            </div>

            {saveModal === "guest" ? (
              <>
                <h2
                  id="save-modal-title"
                  className="text-xl font-semibold text-[#203b2a]"
                >
                  Save this experience
                </h2>

                <p className="mt-2 text-sm leading-6 text-gray-500">
                  Sign in to your Traverse account or create an account to save
                  experiences and access them whenever you want.
                </p>

                <div className="mt-6 grid gap-3">
                  <Link
                    href="/login"
                    className="flex h-11 items-center justify-center rounded-xl bg-[#245b3b] px-5 text-sm font-semibold text-white transition hover:bg-[#19452d]"
                  >
                    Login
                  </Link>

                  <Link
                    href="/register"
                    className="flex h-11 items-center justify-center rounded-xl border border-[#245b3b] px-5 text-sm font-semibold text-[#245b3b] transition hover:bg-[#edf5ef]"
                  >
                    Create an account
                  </Link>

                  <button
                    type="button"
                    onClick={() => setSaveModal(null)}
                    className="h-10 rounded-xl text-sm font-semibold text-gray-500 transition hover:bg-gray-50 hover:text-gray-800"
                  >
                    Cancel
                  </button>
                </div>
              </>
            ) : (
              <>
                <h2
                  id="save-modal-title"
                  className="text-xl font-semibold text-[#203b2a]"
                >
                  Traveler account required
                </h2>

                <p className="mt-2 text-sm leading-6 text-gray-500">
                  Only registered travelers can save experiences to their
                  wishlist. This feature is not available for operator or
                  admin accounts.
                </p>

                <button
                  type="button"
                  onClick={() => setSaveModal(null)}
                  className="mt-6 h-11 w-full rounded-xl bg-[#245b3b] px-5 text-sm font-semibold text-white transition hover:bg-[#19452d]"
                >
                  Okay, got it
                </button>
              </>
            )}
          </div>
        </div>
      )}
    </main>
  );
}
