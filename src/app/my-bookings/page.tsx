
"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  CalendarDays,
  MapPin,
  Search,
  Users,
  Star,
  X,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock3,
  CreditCard,
} from "lucide-react";

import { useAppDispatch, useAppSelector } from "@/redux/hooks";

import {
  getMyBookings,
  cancelBooking,
  acceptCancellationPolicy,
  clearBookingActionMessages,
} from "@/redux/slices/bookingSlice";

import type {
  Booking,
  BookingTour,
  BookingAvailability,
} from "@/redux/slices/bookingSlice";

import {
  createPaymentOrder,
  verifyPayment,
  clearPaymentMessages,
  clearPaymentOrder,
} from "@/redux/slices/paymentSlice";

import {
  submitReview,
  clearReviewMessages,
} from "@/redux/slices/reviewSlice";

// TYPES

interface CancellationPolicySnapshot {
  freeCancellationHours: number;
  partialRefundHours: number;
  partialRefundPercentage: number;
  lateCancellationRefundPercentage: number;
  operatorCancellationRefundPercentage: number;
  noShowRefundPercentage: number;
}

interface BookingWithHistory extends Booking {
  cancellationPolicySnapshot?: CancellationPolicySnapshot | null;
  paidAt?: string | null;
  operatorReview?: {
    reviewedAt?: string | null;
    reason?: string;
  };
  cancellation?: {
    cancelledBy?: string;
    cancelledAt?: string;
    reason?: string;
    refundPercentage?: number | null;
    refundAmount?: number | null;
    refundStatus?: string;
    refundedAmount?: number;
    refundedAt?: string | null;
  };
}

type FilterType =
  | "all"
  | "upcoming"
  | "pending"
  | "completed"
  | "cancelled";


// HELPERS

function getTour(tour: Booking["tour"]): BookingTour | null {
  if (!tour || typeof tour === "string") return null;
  return tour;
}

function getAvailability(
  availability: Booking["availability"]
): BookingAvailability | null {
  if (!availability || typeof availability === "string") {
    return null;
  }

  return availability;
}

function formatPrice(amount?: number, currency = "INR") {
  if (typeof amount !== "number" || !Number.isFinite(amount)) {
    return "Price unavailable";
  }

  try {
    return new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency,
      maximumFractionDigits: 2,
    }).format(amount);
  } catch {
    return `${currency} ${amount}`;
  }
}

function formatDate(value?: string | null) {
  if (!value) return "Date unavailable";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return "Date unavailable";

  return date.toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function formatStatus(value?: string | null) {
  if (!value) return "Unknown";

  return value.replace(/_/g, " ");
}

function getBookingDate(booking: BookingWithHistory) {
  const availability = getAvailability(booking.availability);

  return (
    availability?.startTime ||
    booking.requestedStartTime ||
    null
  );
}

function getDestination(tour: BookingTour | null) {
  const destination = tour?.destination;

  if (!destination) return "";

  return [
    destination.city,
    destination.state,
    destination.country,
  ]
    .filter(Boolean)
    .join(", ");
}

function getStatusStyle(status: string) {
  switch (status) {
    case "confirmed":
    case "completed":
      return "bg-[#edf5ee] text-[#245b3b]";

    case "pending":
    case "pending_approval":
    case "pending_payment":
      return "bg-[#fbf5e8] text-[#96702b]";

    case "declined":
    case "payment_failed":
      return "bg-gray-100 text-gray-600";

    case "cancelled":
      return "bg-[#f0f2ef] text-gray-600";

    default:
      return "bg-gray-100 text-gray-600";
  }
}

function getPaymentStyle(status: string) {
  switch (status) {
    case "paid":
      return "bg-[#edf5ee] text-[#245b3b]";

    case "failed":
      return "bg-gray-100 text-gray-600";

    case "partially_refunded":
      return "bg-[#fbf5e8] text-[#96702b]";

    case "refunded":
      return "bg-[#edf5ee] text-[#245b3b]";

    default:
      return "bg-gray-100 text-gray-600";
  }
}

function isUpcoming(booking: BookingWithHistory) {
  const date = getBookingDate(booking);

  if (!date) return false;

  return (
    new Date(date).getTime() >= Date.now() &&
    ["confirmed", "pending_payment"].includes(booking.status)
  );
}

function canCancelBooking(booking: BookingWithHistory) {
  return [
    "pending",
    "pending_approval",
    "pending_payment",
    "confirmed",
  ].includes(booking.status);
}

// LOAD RAZORPAY CHECKOUT SCRIPT

function loadRazorpayScript(): Promise<boolean> {
  return new Promise((resolve) => {
    if (window.Razorpay) {
      resolve(true);
      return;
    }

    const existingScript = document.querySelector(
      'script[src="https://checkout.razorpay.com/v1/checkout.js"]'
    );

    if (existingScript) {
      existingScript.addEventListener(
        "load",
        () => resolve(true),
        { once: true }
      );

      existingScript.addEventListener(
        "error",
        () => resolve(false),
        { once: true }
      );

      return;
    }

    const script = document.createElement("script");

    script.src = "https://checkout.razorpay.com/v1/checkout.js";
    script.async = true;

    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);

    document.body.appendChild(script);
  });
}

// PAGE

export default function MyBookingsPage() {
  const dispatch = useAppDispatch();
  const router = useRouter();

  const [mounted, setMounted] = useState(false);

  const [search, setSearch] = useState("");
  const [activeFilter, setActiveFilter] =
    useState<FilterType>("all");

  const [expandedBookingId, setExpandedBookingId] =
    useState<string | null>(null);

  const [cancelConfirmationId, setCancelConfirmationId] =
    useState<string | null>(null);

  const [acceptedPolicies, setAcceptedPolicies] =
    useState<Record<string, boolean>>({});

  const [processingPaymentId, setProcessingPaymentId] =
    useState<string | null>(null);

  const [processingCancellationId, setProcessingCancellationId] =
    useState<string | null>(null);

  const [localPaymentError, setLocalPaymentError] =
    useState<string | null>(null);

  // REVIEW MODAL STATE

  const [reviewBooking, setReviewBooking] =
    useState<BookingWithHistory | null>(null);

  const [reviewRating, setReviewRating] = useState(0);
  const [reviewComment, setReviewComment] = useState("");
  const [reviewSubmitted, setReviewSubmitted] = useState(false);

  const [reviewedBookingIds, setReviewedBookingIds] =
    useState<string[]>([]);

  // AUTH STATE

  const { user, isAuthenticated, initialized } = useAppSelector(
    (state) => state.auth
  );

  // BOOKING STATE

  const {
    bookings,
    bookingsLoading,
    bookingsError,
    actionLoading,
    actionError,
    successMessage,
  } = useAppSelector((state) => state.booking);

  // PAYMENT STATE

  const {
    isCreatingOrder,
    isVerifyingPayment,
    error: paymentError,
  } = useAppSelector((state) => state.payment);

  // REVIEW STATE

  const {
    submitting: reviewSubmitting,
    submitError: reviewSubmitError,
  } = useAppSelector((state) => state.review);

  const historyBookings = bookings as BookingWithHistory[];

  const canAccess =
    initialized && isAuthenticated && user?.role === "traveler";

  // INITIALIZE PAGE

  useEffect(() => {
    setMounted(true);
  }, []);

  // AUTHENTICATION AND FETCH BOOKINGS

  useEffect(() => {
    if (!mounted || !initialized) return;

    if (!isAuthenticated) {
      router.replace("/login");
      return;
    }

    if (user?.role !== "traveler") {
      router.replace("/tours");
      return;
    }

    dispatch(getMyBookings());

    return () => {
      dispatch(clearBookingActionMessages());
      dispatch(clearPaymentMessages());
      dispatch(clearReviewMessages());
    };
  }, [
    mounted,
    initialized,
    isAuthenticated,
    user?.role,
    dispatch,
    router,
  ]);

  // SEARCH AND FILTER BOOKINGS

  const filteredBookings = useMemo(() => {
    const query = search.trim().toLowerCase();

    return historyBookings.filter((booking) => {
      const tour = getTour(booking.tour);
      const destination = getDestination(tour);

      const matchesSearch =
        !query ||
        tour?.title?.toLowerCase().includes(query) ||
        destination.toLowerCase().includes(query);

      let matchesFilter = true;

      switch (activeFilter) {
        case "upcoming":
          matchesFilter = isUpcoming(booking);
          break;

        case "pending":
          matchesFilter = [
            "pending",
            "pending_approval",
            "pending_payment",
          ].includes(booking.status);
          break;

        case "completed":
          matchesFilter = booking.status === "completed";
          break;

        case "cancelled":
          matchesFilter = booking.status === "cancelled";
          break;

        default:
          matchesFilter = true;
      }

      return matchesSearch && matchesFilter;
    });
  }, [historyBookings, search, activeFilter]);

  // OPEN REVIEW MODAL

  function openReviewModal(booking: BookingWithHistory) {
    setReviewBooking(booking);
    setReviewRating(0);
    setReviewComment("");
    setReviewSubmitted(false);

    dispatch(clearReviewMessages());
  }

  // CLOSE REVIEW MODAL

  function closeReviewModal() {
    if (reviewSubmitting) return;

    setReviewBooking(null);
    setReviewRating(0);
    setReviewComment("");
    setReviewSubmitted(false);

    dispatch(clearReviewMessages());
  }

  // SUBMIT REVIEW

  async function handleSubmitReview() {
    if (!reviewBooking || reviewRating < 1 || reviewRating > 5) {
      return;
    }

    try {
      await dispatch(
        submitReview({
          bookingId: reviewBooking._id,
          rating: reviewRating,
          comment: reviewComment.trim(),
        })
      ).unwrap();

      setReviewedBookingIds((previous) =>
        previous.includes(reviewBooking._id)
          ? previous
          : [...previous, reviewBooking._id]
      );

      setReviewSubmitted(true);
    } catch {
      // Redux stores the API error.
    }
  }

  // CANCEL BOOKING

  async function handleCancelBooking(bookingId: string) {
    setProcessingCancellationId(bookingId);

    dispatch(clearBookingActionMessages());

    try {
      await dispatch(cancelBooking(bookingId)).unwrap();

      setCancelConfirmationId(null);

      await dispatch(getMyBookings()).unwrap();
    } catch {
      // Redux stores the API error.
    } finally {
      setProcessingCancellationId(null);
    }
  }

  // RAZORPAY PAYMENT

  async function handlePayment(booking: BookingWithHistory) {
    if (booking.status !== "pending_payment") return;
    if (booking.paymentStatus !== "pending") return;

    setLocalPaymentError(null);

    dispatch(clearPaymentMessages());
    dispatch(clearBookingActionMessages());

    setProcessingPaymentId(booking._id);

    try {
      // STEP 1: ACCEPT CANCELLATION POLICY

      if (
        booking.cancellationPolicyAcceptance?.accepted !== true ||
        !booking.cancellationPolicyAcceptance?.acceptedAt
      ) {
        if (!acceptedPolicies[booking._id]) {
          throw new Error(
            "Please accept the cancellation policy before continuing."
          );
        }

        await dispatch(
          acceptCancellationPolicy(booking._id)
        ).unwrap();
      }

      // STEP 2: CREATE RAZORPAY ORDER

      const orderResponse = await dispatch(
        createPaymentOrder({
          bookingId: booking._id,
        })
      ).unwrap();

      const order = orderResponse.data;

      // STEP 3: LOAD RAZORPAY CHECKOUT

      const scriptLoaded = await loadRazorpayScript();

      if (!scriptLoaded || !window.Razorpay) {
        throw new Error(
          "Unable to load the payment window. Please try again."
        );
      }

      // STEP 4: OPEN RAZORPAY CHECKOUT

      const razorpay = new window.Razorpay({
        key: order.keyId,
        amount: order.amount,
        currency: order.currency,
        name: "Traverse",
        description: "Complete your tour booking",
        image: "/traverse-logo-v2.png",
        order_id: order.orderId,

        prefill: {
          name: order.traveler.name,
          email: order.traveler.email,
        },

        theme: {
          color: "#203b2a",
        },

        // STEP 5: VERIFY PAYMENT

        handler: async (response) => {
          try {
            await dispatch(
              verifyPayment(response)
            ).unwrap();

            dispatch(clearPaymentOrder());

            await dispatch(getMyBookings()).unwrap();
          } catch {
            // Redux stores the verification error.
          } finally {
            setProcessingPaymentId(null);
          }
        },

        modal: {
          ondismiss: () => {
            setProcessingPaymentId(null);
          },
        },
      });

      razorpay.open();
    } catch (error) {
      setLocalPaymentError(
        error instanceof Error
          ? error.message
          : "Unable to start payment."
      );

      setProcessingPaymentId(null);
    }
  }

  // AUTH LOADING

  if (!mounted || !initialized) {
    return (
      <main className="flex min-h-[70vh] items-center justify-center bg-[#f8faf7]">
        <p className="text-sm text-gray-500">
          Checking your account...
        </p>
      </main>
    );
  }

  if (!canAccess) {
    return (
      <main className="flex min-h-[70vh] items-center justify-center bg-[#f8faf7]">
        <p className="text-sm text-gray-500">
          Redirecting...
        </p>
      </main>
    );
  }

  // FILTER OPTIONS

  const filters: {
    id: FilterType;
    label: string;
  }[] = [
    { id: "all", label: "All bookings" },
    { id: "upcoming", label: "Upcoming" },
    { id: "pending", label: "Pending" },
    { id: "completed", label: "Completed" },
    { id: "cancelled", label: "Cancelled" },
  ];

  return (
    <main className="min-h-screen bg-[#f8faf7]">
      <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-10 lg:px-8">

        {/* HEADER */}

        <div className="mb-8">
          <Link
            href="/tours"
            className="inline-flex items-center gap-2 text-sm font-medium text-gray-500 transition hover:text-[#203b2a]"
          >
            <ArrowLeft size={17} />
            Explore tours
          </Link>

          <div className="mt-6 flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#55745d]">
                Your travel space
              </p>

              <h1 className="mt-2 text-3xl font-bold tracking-tight text-[#203b2a] sm:text-4xl">
                My bookings
              </h1>

              <p className="mt-2 text-sm text-gray-500">
                View and manage all your booked experiences in one place.
              </p>
            </div>

            <Link
              href="/tours"
              className="inline-flex w-fit items-center justify-center rounded-lg bg-[#203b2a] px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-[#14291d]"
            >
              Explore experiences
            </Link>
          </div>
        </div>

        {/* NOTIFICATIONS */}

        {successMessage && (
          <div className="mb-5 rounded-xl border border-[#dce9dd] bg-[#edf5ee] px-4 py-3 text-sm text-[#245b3b]">
            {successMessage}
          </div>
        )}

        {(actionError || paymentError || localPaymentError) && (
          <div className="mb-5 rounded-xl border border-gray-200 bg-white px-4 py-3 text-sm text-gray-700">
            {localPaymentError || paymentError || actionError}
          </div>
        )}

        {/* SEARCH AND FILTERS */}

        <div className="mb-6 rounded-2xl border border-gray-100 bg-white p-4 shadow-sm sm:p-5">
          <div className="relative">
            <Search
              size={18}
              className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400"
            />

            <input
              type="text"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search by tour name or destination..."
              className="w-full rounded-xl border border-gray-200 bg-[#fbfcfa] py-3 pl-11 pr-4 text-sm text-gray-800 outline-none transition placeholder:text-gray-400 focus:border-[#55745d] focus:bg-white focus:ring-2 focus:ring-[#203b2a]/10"
            />
          </div>

          <div className="mt-4 flex gap-2 overflow-x-auto pb-1">
            {filters.map((filter) => (
              <button
                key={filter.id}
                type="button"
                onClick={() => setActiveFilter(filter.id)}
                className={`shrink-0 rounded-lg px-4 py-2.5 text-sm font-semibold transition ${
                  activeFilter === filter.id
                    ? "bg-[#203b2a] text-white shadow-sm"
                    : "border border-gray-200 bg-white text-gray-600 hover:border-[#55745d] hover:bg-[#f4f8f3] hover:text-[#203b2a]"
                }`}
              >
                {filter.label}
              </button>
            ))}
          </div>
        </div>

        {/* RESULTS HEADER */}

        {!bookingsLoading && !bookingsError && filteredBookings.length > 0 && (
          <div className="mb-4 flex items-center justify-between">
            <p className="text-sm font-semibold text-[#203b2a]">
              {filteredBookings.length}{" "}
              {filteredBookings.length === 1 ? "booking" : "bookings"}
            </p>

            <p className="text-xs text-gray-400">
              Latest bookings first
            </p>
          </div>
        )}

        {/* LOADING */}

        {bookingsLoading && (
          <div className="space-y-4">
            {[1, 2].map((item) => (
              <div
                key={item}
                className="animate-pulse rounded-2xl border border-gray-100 bg-white p-4 sm:p-5"
              >
                <div className="flex flex-col gap-4 sm:flex-row">
                  <div className="h-48 w-full rounded-xl bg-gray-100 sm:h-36 sm:w-48" />

                  <div className="flex-1 space-y-4 py-2">
                    <div className="h-5 w-2/3 rounded bg-gray-100" />
                    <div className="h-4 w-1/3 rounded bg-gray-100" />
                    <div className="h-4 w-1/2 rounded bg-gray-100" />
                    <div className="h-8 w-1/4 rounded bg-gray-100" />
                  </div>

                  <div className="h-28 w-full rounded-xl bg-gray-100 sm:w-44" />
                </div>
              </div>
            ))}
          </div>
        )}

        {/* ERROR */}

        {!bookingsLoading && bookingsError && (
          <div className="rounded-2xl border border-gray-100 bg-white p-8 text-center shadow-sm">
            <p className="text-sm text-gray-600">
              {bookingsError}
            </p>

            <button
              type="button"
              onClick={() => dispatch(getMyBookings())}
              className="mt-5 rounded-lg bg-[#203b2a] px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-[#14291d]"
            >
              Try again
            </button>
          </div>
        )}

        {/* EMPTY STATE */}

        {!bookingsLoading &&
          !bookingsError &&
          filteredBookings.length === 0 && (
            <div className="rounded-2xl border border-gray-100 bg-white px-6 py-16 text-center shadow-sm">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#edf5ee] text-[#245b3b]">
                <CalendarDays size={27} />
              </div>

              <h2 className="mt-5 text-xl font-semibold text-[#203b2a]">
                {bookings.length === 0
                  ? "No bookings yet"
                  : "No matching bookings"}
              </h2>

              <p className="mx-auto mt-2 max-w-sm text-sm leading-6 text-gray-500">
                {bookings.length === 0
                  ? "Your booked experiences will appear here once you make a reservation."
                  : "We couldn't find any bookings matching your search or selected filter."}
              </p>

              {bookings.length === 0 ? (
                <Link
                  href="/tours"
                  className="mt-6 inline-flex rounded-lg bg-[#203b2a] px-5 py-3 text-sm font-semibold text-white transition hover:bg-[#14291d]"
                >
                  Explore experiences
                </Link>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setSearch("");
                    setActiveFilter("all");
                  }}
                  className="mt-6 rounded-lg border border-[#dce9dd] bg-[#edf5ee] px-5 py-2.5 text-sm font-semibold text-[#245b3b] transition hover:bg-[#e3eee4]"
                >
                  Clear filters
                </button>
              )}
            </div>
          )}

        {/* BOOKING CARDS */}

        {!bookingsLoading &&
          !bookingsError &&
          filteredBookings.length > 0 && (
            <div className="space-y-5">
              {filteredBookings.map((booking) => {
                const tour = getTour(booking.tour);

                const availability = getAvailability(
                  booking.availability
                );

                const destination = getDestination(tour);
                const experienceDate = getBookingDate(booking);

                const expanded =
                  expandedBookingId === booking._id;

                const isPayable =
                  booking.status === "pending_payment" &&
                  booking.paymentStatus === "pending";

                const policyAccepted =
                  booking.cancellationPolicyAcceptance?.accepted ===
                    true &&
                  Boolean(
                    booking.cancellationPolicyAcceptance?.acceptedAt
                  );

                const isPaying =
                  processingPaymentId === booking._id;

                const isCancelling =
                  processingCancellationId === booking._id;

                const canReview =
                  booking.paymentStatus === "paid";

                const hasReviewed =
                  reviewedBookingIds.includes(booking._id);

                return (
                  <article
                    key={booking._id}
                    className="overflow-hidden rounded-2xl border border-gray-100 bg-white shadow-sm transition hover:border-[#dce7dc] hover:shadow-md"
                  >
                    <div className="grid grid-cols-1 gap-0 lg:grid-cols-[210px_minmax(0,1fr)_205px]">

                      {/* TOUR IMAGE */}

                      <Link
                        href={
                          tour?._id
                            ? `/tours/${tour._id}`
                            : "/tours"
                        }
                        className="relative h-52 overflow-hidden bg-gray-100 lg:h-full lg:min-h-[220px]"
                      >
                        {tour?.photos?.[0]?.url ? (
                          <Image
                            src={tour.photos[0].url}
                            alt={tour.title || "Booked tour"}
                            fill
                            unoptimized
                            sizes="(max-width: 1024px) 100vw, 210px"
                            className="object-cover transition duration-500 hover:scale-105"
                          />
                        ) : (
                          <div className="flex h-full items-center justify-center text-xs text-gray-400">
                            No image available
                          </div>
                        )}

                        <span
                          className={`absolute left-3 top-3 rounded-md px-3 py-1.5 text-xs font-semibold capitalize shadow-sm ${getStatusStyle(
                            booking.status
                          )}`}
                        >
                          {formatStatus(booking.status)}
                        </span>
                      </Link>

                      {/* MAIN BOOKING INFORMATION */}

                      <div className="min-w-0 p-5 sm:p-6">
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div className="min-w-0">
                            <Link
                              href={
                                tour?._id
                                  ? `/tours/${tour._id}`
                                  : "/tours"
                              }
                              className="text-lg font-bold leading-snug text-[#203b2a] transition hover:text-[#245b3b] sm:text-xl"
                            >
                              {tour?.title ||
                                "Tour details unavailable"}
                            </Link>

                            {destination && (
                              <p className="mt-2 flex items-center gap-1.5 text-sm text-gray-500">
                                <MapPin
                                  size={15}
                                  className="shrink-0 text-[#55745d]"
                                />
                                <span>{destination}</span>
                              </p>
                            )}
                          </div>

                          <span
                            className={`rounded-md px-3 py-1.5 text-xs font-semibold capitalize lg:hidden ${getStatusStyle(
                              booking.status
                            )}`}
                          >
                            {formatStatus(booking.status)}
                          </span>
                        </div>

                        <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2">
                          <div className="flex items-start gap-3">
                            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#edf5ee] text-[#245b3b]">
                              <CalendarDays size={17} />
                            </div>

                            <div>
                              <p className="text-xs text-gray-400">
                                Experience date
                              </p>

                              <p className="mt-1 text-sm font-semibold text-gray-700">
                                {formatDate(experienceDate)}
                              </p>
                            </div>
                          </div>

                          <div className="flex items-start gap-3">
                            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#edf5ee] text-[#245b3b]">
                              <Users size={17} />
                            </div>

                            <div>
                              <p className="text-xs text-gray-400">
                                Participants
                              </p>

                              <p className="mt-1 text-sm font-semibold text-gray-700">
                                {booking.participants}{" "}
                                {booking.participants === 1
                                  ? "guest"
                                  : "guests"}
                              </p>
                            </div>
                          </div>

                          <div className="flex items-start gap-3">
                            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#edf5ee] text-[#245b3b]">
                              <Clock3 size={17} />
                            </div>

                            <div>
                              <p className="text-xs text-gray-400">
                                Booking type
                              </p>

                              <p className="mt-1 text-sm font-semibold capitalize text-gray-700">
                                {booking.bookingType || "Scheduled"}
                              </p>
                            </div>
                          </div>

                          <div className="flex items-start gap-3">
                            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#edf5ee] text-[#245b3b]">
                              <CreditCard size={17} />
                            </div>

                            <div>
                              <p className="text-xs text-gray-400">
                                Payment status
                              </p>

                              <span
                                className={`mt-1 inline-flex rounded-md px-2 py-1 text-xs font-semibold capitalize ${getPaymentStyle(
                                  booking.paymentStatus
                                )}`}
                              >
                                {formatStatus(booking.paymentStatus)}
                              </span>
                            </div>
                          </div>
                        </div>

                        {/* CARD ACTIONS */}

                        <div className="mt-6 flex flex-wrap items-center gap-2 border-t border-gray-100 pt-4">
                          <button
                            type="button"
                            onClick={() => {
                              setExpandedBookingId(
                                expanded ? null : booking._id
                              );

                              setCancelConfirmationId(null);
                            }}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-gray-200 px-3.5 py-2 text-xs font-semibold text-gray-600 transition hover:border-[#55745d] hover:bg-[#f4f8f3] hover:text-[#203b2a]"
                          >
                            {expanded ? (
                              <>
                                Hide details
                                <ChevronUp size={14} />
                              </>
                            ) : (
                              <>
                                Booking details
                                <ChevronDown size={14} />
                              </>
                            )}
                          </button>

                          {tour?._id && (
                            <Link
                              href={`/tours/${tour._id}`}
                              className="rounded-lg px-3.5 py-2 text-xs font-semibold text-[#245b3b] transition hover:bg-[#edf5ee]"
                            >
                              View experience
                            </Link>
                          )}

                          {canCancelBooking(booking) && (
                            <button
                              type="button"
                              onClick={() => {
                                setCancelConfirmationId(
                                  cancelConfirmationId === booking._id
                                    ? null
                                    : booking._id
                                );

                                setExpandedBookingId(null);

                                dispatch(clearBookingActionMessages());
                              }}
                              disabled={isCancelling}
                              className="ml-auto rounded-lg border border-[#dce9dd] bg-[#f4f8f3] px-3 py-2 text-xs font-semibold text-[#55745d] transition hover:border-[#a9c4ad] hover:bg-[#eaf2eb] hover:text-[#203b2a] disabled:cursor-not-allowed disabled:opacity-50"
                            >
                              Cancel booking
                            </button>
                          )}

                          {canReview && (
                            hasReviewed ? (
                              <span className="inline-flex items-center gap-1.5 rounded-lg bg-[#edf5ee] px-3 py-2 text-xs font-semibold text-[#245b3b]">
                                <CheckCircle2 size={14} />
                                Review submitted
                              </span>
                            ) : (
                              <button
                                type="button"
                                onClick={() => openReviewModal(booking)}
                                className="inline-flex items-center gap-1.5 rounded-lg border border-[#dce9dd] bg-[#f4f8f3] px-3 py-2 text-xs font-semibold text-[#245b3b] transition hover:bg-[#eaf2eb]"
                              >
                                <Star size={14} />
                                Write a review
                              </button>
                            )
                          )}
                        </div>

                        {/* PAYMENT POLICY */}

                        {isPayable && !policyAccepted && (
                          <div className="mt-4 rounded-xl border border-[#eadfbd] bg-[#fbf8ef] p-4">
                            <p className="text-sm font-semibold text-[#755b26]">
                              Before payment
                            </p>

                            <p className="mt-1 text-sm leading-5 text-[#806a3d]">
                              Please review and accept the cancellation
                              policy before paying for this booking.
                            </p>

                            <label className="mt-3 flex cursor-pointer items-start gap-2 text-sm text-[#755b26]">
                              <input
                                type="checkbox"
                                checked={
                                  acceptedPolicies[booking._id] || false
                                }
                                onChange={(event) =>
                                  setAcceptedPolicies((previous) => ({
                                    ...previous,
                                    [booking._id]:
                                      event.target.checked,
                                  }))
                                }
                                className="mt-1 accent-[#203b2a]"
                              />

                              <span>
                                I accept the cancellation policy for this
                                booking.
                              </span>
                            </label>
                          </div>
                        )}

                        {isPayable && policyAccepted && (
                          <p className="mt-3 text-xs text-[#245b3b]">
                            Cancellation policy accepted.
                          </p>
                        )}
                      </div>

                      {/* PRICE AND PRIMARY ACTIONS */}

                      <div className="flex flex-col justify-between border-t border-gray-100 bg-[#fbfcfa] p-5 lg:border-l lg:border-t-0 lg:p-5">
                        <div>
                          <span
                            className={`hidden rounded-md px-3 py-1.5 text-xs font-semibold capitalize lg:inline-flex ${getStatusStyle(
                              booking.status
                            )}`}
                          >
                            {formatStatus(booking.status)}
                          </span>

                          <p className="mt-4 text-xs font-medium text-gray-400">
                            Total amount
                          </p>

                          <p className="mt-1 text-2xl font-bold tracking-tight text-[#203b2a]">
                            {formatPrice(
                              booking.totalPrice,
                              booking.currency
                            )}
                          </p>

                          <p className="mt-1 text-xs text-gray-400">
                            {booking.participants}{" "}
                            {booking.participants === 1
                              ? "participant"
                              : "participants"}
                          </p>
                        </div>

                        <div className="mt-5 space-y-2">
                          {isPayable && (
                            <button
                              type="button"
                              onClick={() => handlePayment(booking)}
                              disabled={
                                Boolean(processingPaymentId) ||
                                isCreatingOrder ||
                                isVerifyingPayment
                              }
                              className="flex w-full items-center justify-center rounded-lg bg-[#203b2a] px-4 py-3 text-sm font-semibold text-white transition hover:bg-[#14291d] disabled:cursor-not-allowed disabled:opacity-60"
                            >
                              {isPaying
                                ? "Processing..."
                                : "Pay now"}
                            </button>
                          )}

                          {!isPayable && booking.status === "confirmed" && (
                            <div className="rounded-lg border border-[#dce9dd] bg-[#edf5ee] px-3 py-2.5 text-center text-xs font-semibold text-[#245b3b]">
                              Booking confirmed
                            </div>
                          )}

                          {booking.status === "pending_approval" && (
                            <div className="rounded-lg border border-[#eadfbd] bg-[#fbf8ef] px-3 py-2.5 text-center text-xs font-semibold text-[#806a3d]">
                              Awaiting approval
                            </div>
                          )}

                          {booking.status === "completed" && (
                            <div className="rounded-lg border border-[#dce9dd] bg-[#edf5ee] px-3 py-2.5 text-center text-xs font-semibold text-[#245b3b]">
                              Experience completed
                            </div>
                          )}

                          {booking.status === "cancelled" && (
                            <div className="rounded-lg border border-gray-200 bg-gray-100 px-3 py-2.5 text-center text-xs font-semibold text-gray-600">
                              Booking cancelled
                            </div>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* CANCELLATION CONFIRMATION */}

                    {cancelConfirmationId === booking._id && (
                      <div className="border-t border-[#dce9dd] bg-[#f4f8f3] p-4 sm:px-6">
                        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                          <div>
                            <p className="text-sm font-semibold text-[#203b2a]">
                              Are you sure you want to cancel?
                            </p>

                            <p className="mt-1 max-w-2xl text-xs leading-5 text-gray-600">
                              {booking.paymentStatus === "paid"
                                ? "The saved cancellation policy will be applied and any eligible refund will be calculated."
                                : "This booking has not been paid. No payment refund is expected."}
                            </p>
                          </div>

                          <div className="flex shrink-0 flex-wrap gap-2">
                            <button
                              type="button"
                              onClick={() =>
                                handleCancelBooking(booking._id)
                              }
                              disabled={isCancelling || actionLoading}
                              className="rounded-lg bg-[#203b2a] px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-[#14291d] disabled:cursor-not-allowed disabled:opacity-50"
                            >
                              {isCancelling
                                ? "Cancelling..."
                                : "Confirm cancellation"}
                            </button>

                            <button
                              type="button"
                              onClick={() =>
                                setCancelConfirmationId(null)
                              }
                              disabled={isCancelling}
                              className="rounded-lg border border-gray-200 bg-white px-4 py-2.5 text-xs font-semibold text-gray-600 transition hover:border-[#a9c4ad] hover:bg-[#f9fbf8] hover:text-[#203b2a] disabled:opacity-50"
                            >
                              Keep booking
                            </button>
                          </div>
                        </div>
                      </div>
                    )}

                    {/* EXPANDED BOOKING DETAILS */}

                    {expanded && (
                      <div className="border-t border-gray-100 bg-[#fbfcfa] p-5 sm:px-6">
                        <h3 className="text-sm font-bold text-[#203b2a]">
                          Booking details
                        </h3>

                        <div className="mt-4 grid gap-x-8 gap-y-4 sm:grid-cols-2 lg:grid-cols-3">
                          <div>
                            <p className="text-xs text-gray-400">
                              Booking reference
                            </p>

                            <p className="mt-1 break-all text-sm font-medium text-gray-700">
                              {booking._id}
                            </p>
                          </div>

                          <div>
                            <p className="text-xs text-gray-400">
                              Booking type
                            </p>

                            <p className="mt-1 text-sm font-medium capitalize text-gray-700">
                              {booking.bookingType || "Scheduled"}
                            </p>
                          </div>

                          <div>
                            <p className="text-xs text-gray-400">
                              Start date
                            </p>

                            <p className="mt-1 text-sm font-medium text-gray-700">
                              {formatDate(experienceDate)}
                            </p>
                          </div>

                          <div>
                            <p className="text-xs text-gray-400">
                              End date
                            </p>

                            <p className="mt-1 text-sm font-medium text-gray-700">
                              {formatDate(
                                availability?.endTime ||
                                  booking.requestedEndTime
                              )}
                            </p>
                          </div>

                          <div>
                            <p className="text-xs text-gray-400">
                              Price per guest
                            </p>

                            <p className="mt-1 text-sm font-medium text-gray-700">
                              {formatPrice(
                                booking.pricePerParticipant,
                                booking.currency
                              )}
                            </p>
                          </div>

                          <div>
                            <p className="text-xs text-gray-400">
                              Booking created
                            </p>

                            <p className="mt-1 text-sm font-medium text-gray-700">
                              {formatDate(booking.createdAt)}
                            </p>
                          </div>
                        </div>

                        {booking.specialRequirements && (
                          <div className="mt-5">
                            <p className="text-xs text-gray-400">
                              Special requirements
                            </p>

                            <p className="mt-1 text-sm text-gray-700">
                              {booking.specialRequirements}
                            </p>
                          </div>
                        )}

                        {booking.bookingType === "custom" &&
                          booking.operatorReview?.reason && (
                            <div className="mt-5">
                              <p className="text-xs text-gray-400">
                                Operator note
                              </p>

                              <p className="mt-1 text-sm text-gray-700">
                                {booking.operatorReview.reason}
                              </p>
                            </div>
                          )}

                        {booking.cancellation?.reason && (
                          <div className="mt-5">
                            <p className="text-xs text-gray-400">
                              Cancellation information
                            </p>

                            <p className="mt-1 text-sm text-gray-700">
                              {booking.cancellation.reason}
                            </p>
                          </div>
                        )}

                        {booking.cancellation?.refundAmount != null && (
                          <div className="mt-5">
                            <p className="text-xs text-gray-400">
                              Recorded refund amount
                            </p>

                            <p className="mt-1 text-sm font-semibold text-[#245b3b]">
                              {formatPrice(
                                booking.cancellation.refundAmount,
                                booking.currency
                              )}
                            </p>
                          </div>
                        )}

                        {booking.cancellation?.refundStatus && (
                          <div className="mt-5">
                            <p className="text-xs text-gray-400">
                              Refund status
                            </p>

                            <p className="mt-1 text-sm font-medium capitalize text-gray-700">
                              {formatStatus(
                                booking.cancellation.refundStatus
                              )}
                            </p>
                          </div>
                        )}

                        {booking.status === "pending_approval" && (
                          <p className="mt-5 rounded-lg bg-[#fbf8ef] p-3 text-sm text-[#806a3d]">
                            Your custom booking request is waiting for
                            operator approval. You can pay after it is
                            approved.
                          </p>
                        )}

                        {booking.status === "pending_payment" && (
                          <p className="mt-5 rounded-lg bg-[#fbf8ef] p-3 text-sm text-[#806a3d]">
                            Your booking is approved and waiting for
                            payment.
                          </p>
                        )}

                        {booking.status === "declined" && (
                          <p className="mt-5 rounded-lg bg-gray-100 p-3 text-sm text-gray-600">
                            Your booking request was declined.
                          </p>
                        )}
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          )}
      </div>

      {/* REVIEW MODAL */}

      {reviewBooking && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/45 p-4 backdrop-blur-[3px]"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) {
              closeReviewModal();
            }
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="review-modal-title"
            className="review-modal-enter relative my-auto w-full max-w-md overflow-hidden rounded-3xl bg-white shadow-2xl"
          >
            <button
              type="button"
              onClick={closeReviewModal}
              disabled={reviewSubmitting}
              aria-label="Close review modal"
              className="absolute right-4 top-4 z-10 rounded-full bg-white/90 p-2 text-gray-500 shadow-sm transition hover:bg-gray-100 hover:text-gray-800 disabled:opacity-50"
            >
              <X size={19} />
            </button>

            {!reviewSubmitted ? (
              <>
                <div className="bg-[#f3f8f3] px-6 pb-5 pt-8 text-center">
                  <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-white text-[#245b3b] shadow-sm">
                    <Star size={27} />
                  </div>

                  <h2
                    id="review-modal-title"
                    className="mt-4 text-2xl font-semibold tracking-tight text-[#203b2a]"
                  >
                    How was your experience?
                  </h2>

                  <p className="mt-2 text-sm leading-6 text-gray-500">
                    Your feedback helps other travelers discover
                    wonderful experiences.
                  </p>
                </div>

                <div className="px-6 py-6">
                  <div className="rounded-xl border border-gray-100 bg-white p-3">
                    <p className="text-sm font-semibold text-[#203b2a]">
                      {getTour(reviewBooking.tour)?.title ||
                        "Your booked experience"}
                    </p>

                    <p className="mt-1 text-xs text-gray-500">
                      {getDestination(getTour(reviewBooking.tour))}
                    </p>
                  </div>

                  <div className="mt-6 text-center">
                    <p className="text-sm font-semibold text-gray-700">
                      Rate your experience
                    </p>

                    <div className="mt-3 flex items-center justify-center gap-2">
                      {[1, 2, 3, 4, 5].map((star) => (
                        <button
                          key={star}
                          type="button"
                          onClick={() => setReviewRating(star)}
                          aria-label={`Rate ${star} out of 5`}
                          aria-pressed={reviewRating === star}
                          className="rounded-lg p-1 transition duration-150 hover:scale-110 focus:outline-none focus:ring-2 focus:ring-[#245b3b]/30"
                        >
                          <Star
                            size={32}
                            strokeWidth={1.8}
                            className={
                              star <= reviewRating
                                ? "fill-[#e6ad3e] text-[#e6ad3e]"
                                : "fill-gray-100 text-gray-300"
                            }
                          />
                        </button>
                      ))}
                    </div>

                    <p className="mt-2 min-h-5 text-sm font-medium text-[#245b3b]">
                      {reviewRating === 1 && "Poor"}
                      {reviewRating === 2 && "Fair"}
                      {reviewRating === 3 && "Good"}
                      {reviewRating === 4 && "Very good"}
                      {reviewRating === 5 && "Excellent!"}
                      {reviewRating === 0 && "Tap a star to rate"}
                    </p>
                  </div>

                  <div className="mt-6">
                    <div className="flex items-center justify-between">
                      <label
                        htmlFor="review-comment"
                        className="text-sm font-semibold text-gray-700"
                      >
                        Tell us about your experience
                      </label>

                      <span className="text-xs text-gray-400">
                        Optional
                      </span>
                    </div>

                    <textarea
                      id="review-comment"
                      value={reviewComment}
                      onChange={(event) =>
                        setReviewComment(
                          event.target.value.slice(0, 1000)
                        )
                      }
                      rows={4}
                      maxLength={1000}
                      placeholder="What did you enjoy most?"
                      className="mt-2 w-full resize-none rounded-xl border border-gray-200 bg-white px-4 py-3 text-sm leading-6 text-gray-700 outline-none transition placeholder:text-gray-400 focus:border-[#245b3b] focus:ring-2 focus:ring-[#245b3b]/10"
                    />

                    <p className="mt-1 text-right text-xs text-gray-400">
                      {reviewComment.length}/1000
                    </p>
                  </div>

                  {reviewSubmitError && (
                    <div className="mt-3 rounded-xl bg-gray-100 px-4 py-3 text-sm text-gray-700">
                      {reviewSubmitError}
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={handleSubmitReview}
                    disabled={reviewRating === 0 || reviewSubmitting}
                    className="mt-5 flex w-full items-center justify-center gap-2 rounded-xl bg-[#203b2a] px-5 py-3.5 text-sm font-semibold text-white transition hover:bg-[#14291d] disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {reviewSubmitting ? (
                      <>
                        <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" />
                        Submitting review...
                      </>
                    ) : (
                      "Submit review"
                    )}
                  </button>

                  <p className="mt-3 text-center text-xs text-gray-400">
                    One review per booking.
                  </p>
                </div>
              </>
            ) : (
              <div className="px-6 py-12 text-center">
                <div className="review-success-icon mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-[#edf5ee] text-[#245b3b]">
                  <CheckCircle2 size={38} strokeWidth={1.8} />
                </div>

                <h2
                  id="review-modal-title"
                  className="mt-6 text-2xl font-semibold text-[#203b2a]"
                >
                  Thank you!
                </h2>

                <p className="mt-2 text-sm leading-6 text-gray-500">
                  Your review has been submitted successfully.
                  Your feedback helps the next traveler.
                </p>

                <div className="mt-5 flex justify-center gap-1">
                  {[1, 2, 3, 4, 5].map((star) => (
                    <Star
                      key={star}
                      size={23}
                      className={
                        star <= reviewRating
                          ? "fill-[#e6ad3e] text-[#e6ad3e]"
                          : "text-gray-200"
                      }
                    />
                  ))}
                </div>

                <button
                  type="button"
                  onClick={closeReviewModal}
                  className="mt-8 w-full rounded-xl bg-[#203b2a] px-5 py-3.5 text-sm font-semibold text-white transition hover:bg-[#14291d]"
                >
                  Done
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      <style jsx>{`
        .review-modal-enter {
          animation: reviewModalEnter 220ms ease-out both;
        }

        .review-success-icon {
          animation: reviewSuccessEnter 300ms ease-out both;
        }

        @keyframes reviewModalEnter {
          from {
            opacity: 0;
            transform: translateY(10px) scale(0.98);
          }
          to {
            opacity: 1;
            transform: translateY(0) scale(1);
          }
        }

        @keyframes reviewSuccessEnter {
          from {
            opacity: 0;
            transform: scale(0.85);
          }
          to {
            opacity: 1;
            transform: scale(1);
          }
        }

        @media (prefers-reduced-motion: reduce) {
          .review-modal-enter,
          .review-success-icon {
            animation: none;
          }
        }
      `}</style>
    </main>
  );
}
