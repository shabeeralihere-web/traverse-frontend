
"use client";

import { useEffect, useMemo, useState } from "react";

import { useAppDispatch, useAppSelector } from "@/redux/hooks";

import {
  getAdminBookings,
  getOperatorBookings,
  approveCustomBooking,
  declineBooking,
  clearManagedBookings,
  clearBookingActionMessages,
} from "@/redux/slices/bookingSlice";

import type {
  Booking,
  BookingStatus,
} from "@/redux/slices/bookingSlice";

type BookingManagementProps = {
  role: "admin" | "operator";
};

const statusOptions: ("all" | BookingStatus)[] = [
  "all",
  "pending",
  "pending_approval",
  "pending_payment",
  "confirmed",
  "declined",
  "cancelled",
  "completed",
  "payment_failed",
  "expired",
];

function formatStatus(status?: string) {
  if (!status) return "Unknown";

  return status
    .replace(/_/g, " ")
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function getTraveler(booking: Booking) {
  if (typeof booking.traveler === "string") {
    return {
      name: "Traveler",
      email: "",
    };
  }

  return {
    name: booking.traveler?.name || "Traveler",
    email: booking.traveler?.email || "",
  };
}

function formatDestination(
  destination?: {
    country?: string;
    state?: string;
    city?: string;
  }
) {
  if (!destination) return "";

  return [
    destination.city,
    destination.state,
    destination.country,
  ]
    .filter(Boolean)
    .join(", ");
}

function getTour(booking: Booking) {
  if (typeof booking.tour === "string") {
    return {
      title: "Tour details unavailable",
      destination: "",
    };
  }

  return {
    title: booking.tour?.title || "Untitled tour",
    destination: formatDestination(booking.tour?.destination),
  };
}

function getAvailability(booking: Booking) {
  if (
    !booking.availability ||
    typeof booking.availability === "string"
  ) {
    return null;
  }

  return booking.availability;
}

function formatDate(value?: string | null) {
  if (!value) return "Date unavailable";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "Date unavailable";
  }

  return date.toLocaleString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function toDateTimeLocal(value?: string) {
  if (!value) return "";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "";
  }

  const timezoneOffset = date.getTimezoneOffset() * 60000;

  return new Date(date.getTime() - timezoneOffset)
    .toISOString()
    .slice(0, 16);
}

function formatPrice(amount: number, currency: string) {
  try {
    return new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency: currency || "INR",
      maximumFractionDigits: 2,
    }).format(amount || 0);
  } catch {
    return `${currency || "INR"} ${amount || 0}`;
  }
}

function StatusBadge({
  status,
}: {
  status: BookingStatus;
}) {
  const styles: Record<BookingStatus, string> = {
    pending: "bg-amber-50 text-amber-700 border-amber-200",
    pending_approval: "bg-orange-50 text-orange-700 border-orange-200",
    pending_payment: "bg-yellow-50 text-yellow-700 border-yellow-200",
    confirmed: "bg-green-50 text-green-700 border-green-200",
    declined: "bg-red-50 text-red-700 border-red-200",
    cancelled: "bg-gray-100 text-gray-600 border-gray-200",
    completed: "bg-emerald-50 text-emerald-700 border-emerald-200",
    payment_failed: "bg-red-50 text-red-700 border-red-200",
    expired: "bg-gray-100 text-gray-600 border-gray-200",
  };

  return (
    <span
      className={`inline-flex rounded-full border px-3 py-1 text-xs font-semibold ${styles[status]}`}
    >
      {formatStatus(status)}
    </span>
  );
}

function PaymentBadge({
  status,
}: {
  status: Booking["paymentStatus"];
}) {
  const styles: Record<Booking["paymentStatus"], string> = {
    pending: "bg-yellow-50 text-yellow-700",
    paid: "bg-green-50 text-green-700",
    failed: "bg-red-50 text-red-700",
    partially_refunded: "bg-orange-50 text-orange-700",
    refunded: "bg-gray-100 text-gray-700",
  };

  return (
    <span
      className={`inline-flex rounded-full px-3 py-1 text-xs font-semibold ${styles[status]}`}
    >
      Payment: {formatStatus(status)}
    </span>
  );
}

export default function BookingManagement({
  role,
}: BookingManagementProps) {
  const dispatch = useAppDispatch();

  const {
    managedBookings,
    managedBookingsLoading,
    managedBookingsError,
    actionLoading,
    actionError,
    successMessage,
  } = useAppSelector((state) => state.booking);

  const bookings = managedBookings || [];

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<
    "all" | BookingStatus
  >("all");

  const [processingId, setProcessingId] = useState<string | null>(
    null
  );

  const [approvalBookingId, setApprovalBookingId] = useState<
    string | null
  >(null);

  const [approvalStartTime, setApprovalStartTime] = useState("");
  const [approvalEndTime, setApprovalEndTime] = useState("");
  const [approvalCapacity, setApprovalCapacity] = useState("");
  const [approvalPrice, setApprovalPrice] = useState("");
  const [approvalReason, setApprovalReason] = useState("");

  // FETCH BOOKINGS

  useEffect(() => {
    dispatch(clearBookingActionMessages());

    if (role === "admin") {
      dispatch(getAdminBookings());
    } else {
      dispatch(getOperatorBookings());
    }

    return () => {
      dispatch(clearManagedBookings());
      dispatch(clearBookingActionMessages());
    };
  }, [dispatch, role]);

  // SEARCH AND FILTER

  const filteredBookings = useMemo(() => {
    const searchValue = search.trim().toLowerCase();

    return bookings.filter((booking) => {
      const traveler = getTraveler(booking);
      const tour = getTour(booking);

      const matchesSearch =
        !searchValue ||
        traveler.name.toLowerCase().includes(searchValue) ||
        traveler.email.toLowerCase().includes(searchValue) ||
        tour.title.toLowerCase().includes(searchValue) ||
        tour.destination.toLowerCase().includes(searchValue) ||
        booking._id.toLowerCase().includes(searchValue);

      const matchesStatus =
        statusFilter === "all" ||
        booking.status === statusFilter;

      return matchesSearch && matchesStatus;
    });
  }, [bookings, search, statusFilter]);

  // SUMMARY

  const awaitingReviewCount = bookings.filter(
    (booking) =>
      booking.status === "pending_approval" ||
      booking.status === "pending"
  ).length;

  const confirmedCount = bookings.filter(
    (booking) => booking.status === "confirmed"
  ).length;

  const totalParticipants = bookings.reduce(
    (total, booking) =>
      total + (Number(booking.participants) || 0),
    0
  );

  // REFRESH

  function refreshBookings() {
    if (role === "admin") {
      dispatch(getAdminBookings());
    } else {
      dispatch(getOperatorBookings());
    }
  }

  // OPEN CUSTOM BOOKING APPROVAL FORM

  function openApprovalForm(booking: Booking) {
    setApprovalBookingId(booking._id);

    setApprovalStartTime(
      toDateTimeLocal(booking.requestedStartTime)
    );

    setApprovalEndTime(
      toDateTimeLocal(booking.requestedEndTime)
    );

    setApprovalCapacity(String(booking.participants || 1));

    setApprovalPrice(
      String(booking.pricePerParticipant || "")
    );

    setApprovalReason("");
    dispatch(clearBookingActionMessages());
  }

  function closeApprovalForm() {
    setApprovalBookingId(null);
    setApprovalStartTime("");
    setApprovalEndTime("");
    setApprovalCapacity("");
    setApprovalPrice("");
    setApprovalReason("");
  }

  // APPROVE CUSTOM BOOKING

  async function handleApproveBooking(booking: Booking) {
    if (!approvalStartTime || !approvalEndTime) {
      alert("Please select the final departure start and end times.");
      return;
    }

    const startTime = new Date(approvalStartTime);
    const endTime = new Date(approvalEndTime);

    if (
      Number.isNaN(startTime.getTime()) ||
      Number.isNaN(endTime.getTime()) ||
      endTime <= startTime
    ) {
      alert("The departure end time must be later than its start time.");
      return;
    }

    const capacity = Number(approvalCapacity);
    const pricePerParticipant = Number(approvalPrice);

    if (
      !Number.isInteger(capacity) ||
      capacity < booking.participants ||
      capacity > 500
    ) {
      alert(
        `Capacity must be a whole number between ${booking.participants} and 500.`
      );
      return;
    }

    if (
      !Number.isFinite(pricePerParticipant) ||
      pricePerParticipant <= 0
    ) {
      alert("Price per participant must be greater than zero.");
      return;
    }

    if (approvalReason.length > 1000) {
      alert("Review reason cannot exceed 1000 characters.");
      return;
    }

    setProcessingId(booking._id);
    dispatch(clearBookingActionMessages());

    try {
      await dispatch(
        approveCustomBooking({
          bookingId: booking._id,
          startTime: startTime.toISOString(),
          endTime: endTime.toISOString(),
          capacity,
          pricePerParticipant,
          reason: approvalReason.trim(),
        })
      ).unwrap();

      closeApprovalForm();
    } catch {
      // Redux stores and displays the backend error.
    } finally {
      setProcessingId(null);
    }
  }

  // DECLINE BOOKING

  async function handleDeclineBooking(bookingId: string) {
    const confirmed = window.confirm(
      "Are you sure you want to decline this booking request?"
    );

    if (!confirmed) return;

    setProcessingId(bookingId);
    dispatch(clearBookingActionMessages());

    try {
      await dispatch(declineBooking(bookingId)).unwrap();

      if (approvalBookingId === bookingId) {
        closeApprovalForm();
      }
    } catch {
      // Redux stores and displays the backend error.
    } finally {
      setProcessingId(null);
    }
  }

  return (
    <div className="space-y-6">

      {/* PAGE HEADING */}

      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-sm font-medium text-green-700">
            {role === "admin"
              ? "Admin dashboard"
              : "Operator dashboard"}
          </p>

          <h1 className="mt-1 text-2xl font-bold tracking-tight text-gray-900 sm:text-3xl">
            Booking Management
          </h1>

          <p className="mt-2 text-sm text-gray-500">
            {role === "admin"
              ? "View and manage bookings across all tours."
              : "View and manage bookings for your tours."}
          </p>
        </div>

        <button
          type="button"
          onClick={refreshBookings}
          disabled={managedBookingsLoading}
          className="inline-flex items-center justify-center rounded-lg border border-gray-200 bg-white px-4 py-2.5 text-sm font-semibold text-gray-700 transition hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {managedBookingsLoading
            ? "Refreshing..."
            : "Refresh bookings"}
        </button>
      </div>

      {/* SUMMARY CARDS */}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <SummaryCard
          label="Total bookings"
          value={bookings.length}
          description="Bookings received"
        />

        <SummaryCard
          label="Awaiting review"
          value={awaitingReviewCount}
          description="Requests needing a decision"
        />

        <SummaryCard
          label="Confirmed"
          value={confirmedCount}
          description="Successfully paid bookings"
        />

        <SummaryCard
          label="Participants"
          value={totalParticipants}
          description="Total people booked"
        />
      </div>

      {/* SEARCH AND FILTERS */}

      <div className="rounded-xl border border-gray-200 bg-white p-4 shadow-sm">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-[1fr_220px]">
          <div>
            <label
              htmlFor="booking-search"
              className="mb-1.5 block text-sm font-medium text-gray-700"
            >
              Search bookings
            </label>

            <input
              id="booking-search"
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search traveler, email, tour, or booking ID..."
              className="w-full rounded-lg border border-gray-300 px-4 py-2.5 text-sm outline-none transition placeholder:text-gray-400 focus:border-green-600 focus:ring-2 focus:ring-green-100"
            />
          </div>

          <div>
            <label
              htmlFor="booking-status"
              className="mb-1.5 block text-sm font-medium text-gray-700"
            >
              Booking status
            </label>

            <select
              id="booking-status"
              value={statusFilter}
              onChange={(event) =>
                setStatusFilter(
                  event.target.value as "all" | BookingStatus
                )
              }
              className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2.5 text-sm outline-none focus:border-green-600 focus:ring-2 focus:ring-green-100"
            >
              {statusOptions.map((status) => (
                <option key={status} value={status}>
                  {status === "all"
                    ? "All statuses"
                    : formatStatus(status)}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* MESSAGES */}

      {managedBookingsError && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {managedBookingsError}
        </div>
      )}

      {actionError && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {actionError}
        </div>
      )}

      {successMessage && (
        <div className="rounded-lg border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-700">
          {successMessage}
        </div>
      )}

      {/* BOOKINGS */}

      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold text-gray-900">
            Bookings
          </h2>

          <span className="text-sm text-gray-500">
            {filteredBookings.length} result
            {filteredBookings.length === 1 ? "" : "s"}
          </span>
        </div>

        {managedBookingsLoading && bookings.length === 0 ? (
          <div className="rounded-xl border border-gray-200 bg-white p-10 text-center">
            <div className="mx-auto h-8 w-8 animate-spin rounded-full border-4 border-green-100 border-t-green-700" />

            <p className="mt-3 text-sm text-gray-500">
              Loading bookings...
            </p>
          </div>
        ) : filteredBookings.length === 0 ? (
          <div className="rounded-xl border border-dashed border-gray-300 bg-white px-5 py-12 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-green-50 text-xl text-green-700">
              <span aria-hidden="true">▤</span>
            </div>

            <h3 className="mt-4 font-semibold text-gray-900">
              No bookings found
            </h3>

            <p className="mt-1 text-sm text-gray-500">
              {search || statusFilter !== "all"
                ? "Try changing your search or status filter."
                : "Bookings will appear here when travelers book your tours."}
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {filteredBookings.map((booking) => {
              const traveler = getTraveler(booking);
              const tour = getTour(booking);
              const availability = getAvailability(booking);

              const isProcessing =
                processingId === booking._id;

              const isCustom =
                booking.bookingType === "custom";

              const needsApproval =
                booking.status === "pending_approval";

              const canDecline =
                booking.status === "pending_approval" ||
                booking.status === "pending";

              const isApprovalOpen =
                approvalBookingId === booking._id;

              return (
                <article
                  key={booking._id}
                  className="rounded-xl border border-gray-200 bg-white p-4 shadow-sm transition hover:border-gray-300 sm:p-5"
                >
                  <div className="flex flex-col gap-4">

                    {/* STATUS AND BOOKING ID */}

                    <div className="flex flex-wrap items-center gap-2">
                      <StatusBadge status={booking.status} />

                      <PaymentBadge status={booking.paymentStatus} />

                      <span className="break-all text-xs text-gray-400">
                        Booking ID: {booking._id}
                      </span>
                    </div>

                    {/* TOUR DETAILS */}

                    <div>
                      <h3 className="break-words text-lg font-semibold text-gray-900">
                        {tour.title}
                      </h3>

                      {tour.destination && (
                        <p className="mt-1 text-sm text-gray-500">
                          {tour.destination}
                        </p>
                      )}

                      <p className="mt-2 text-xs font-medium text-gray-500">
                        Booking type:{" "}
                        <span className="capitalize text-gray-700">
                          {booking.bookingType || "Scheduled"}
                        </span>
                      </p>
                    </div>

                    {/* BOOKING INFORMATION */}

                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
                      <InfoItem
                        label="Traveler"
                        value={traveler.name}
                        detail={traveler.email}
                      />

                      <InfoItem
                        label={
                          isCustom && !availability
                            ? "Requested start"
                            : "Departure start"
                        }
                        value={
                          isCustom && !availability
                            ? formatDate(booking.requestedStartTime)
                            : formatDate(availability?.startTime)
                        }
                        detail={
                          isCustom && !availability
                            ? `Requested end: ${formatDate(booking.requestedEndTime)}`
                            : availability?.endTime
                              ? `Ends ${formatDate(availability.endTime)}`
                              : undefined
                        }
                      />

                      <InfoItem
                        label="Participants"
                        value={`${booking.participants || 0} ${
                          booking.participants === 1
                            ? "person"
                            : "people"
                        }`}
                      />

                      <InfoItem
                        label="Total price"
                        value={formatPrice(
                          booking.totalPrice,
                          booking.currency
                        )}
                        detail={`Per person: ${formatPrice(
                          booking.pricePerParticipant,
                          booking.currency
                        )}`}
                      />
                    </div>

                    {/* CANCELLATION POLICY ACCEPTANCE */}

                    {booking.status === "pending_payment" && (
                      <div className="rounded-lg border border-yellow-200 bg-yellow-50 p-3">
                        <p className="text-sm font-semibold text-yellow-800">
                          Awaiting traveler payment
                        </p>

                        <p className="mt-1 text-xs text-yellow-700">
                          {booking.cancellationPolicyAcceptance?.accepted
                            ? "Cancellation policy accepted. The traveler can complete payment."
                            : "The traveler must accept the cancellation policy before payment."}
                        </p>
                      </div>
                    )}

                    {/* SPECIAL REQUIREMENTS */}

                    {booking.specialRequirements && (
                      <div className="rounded-lg bg-gray-50 p-3">
                        <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">
                          Special requirements
                        </p>

                        <p className="mt-1 whitespace-pre-wrap text-sm text-gray-700">
                          {booking.specialRequirements}
                        </p>
                      </div>
                    )}

                    {/* CANCELLATION INFORMATION */}

                    {booking.status === "cancelled" &&
                      booking.cancellation && (
                        <div className="rounded-lg border border-gray-200 bg-gray-50 p-3">
                          <p className="text-sm font-semibold text-gray-800">
                            Cancellation information
                          </p>

                          {booking.cancellation.reason && (
                            <p className="mt-1 text-sm text-gray-600">
                              Reason: {booking.cancellation.reason}
                            </p>
                          )}

                          {booking.cancellation.refundAmount != null && (
                            <p className="mt-1 text-sm text-gray-600">
                              Refund amount:{" "}
                              {formatPrice(
                                booking.cancellation.refundAmount,
                                booking.currency
                              )}
                            </p>
                          )}

                          {booking.cancellation.refundStatus && (
                            <p className="mt-1 text-xs text-gray-500">
                              Refund status:{" "}
                              {formatStatus(
                                booking.cancellation.refundStatus
                              )}
                            </p>
                          )}
                        </div>
                      )}

                    {/* BOOKING DATE */}

                    {booking.createdAt && (
                      <p className="text-xs text-gray-400">
                        Booked on {formatDate(booking.createdAt)}
                      </p>
                    )}

                    {/* CUSTOM BOOKING APPROVAL */}

                    {needsApproval && isCustom && (
                      <div className="border-t border-gray-100 pt-4">
                        {!isApprovalOpen ? (
                          <div className="flex flex-col gap-2 sm:flex-row">
                            <button
                              type="button"
                              onClick={() =>
                                openApprovalForm(booking)
                              }
                              disabled={
                                isProcessing || actionLoading
                              }
                              className="rounded-lg bg-green-700 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-green-800 disabled:cursor-not-allowed disabled:opacity-60"
                            >
                              Review and approve
                            </button>

                            <button
                              type="button"
                              onClick={() =>
                                handleDeclineBooking(booking._id)
                              }
                              disabled={
                                isProcessing || actionLoading
                              }
                              className="rounded-lg border border-red-200 bg-white px-4 py-2.5 text-sm font-semibold text-red-600 transition hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-60"
                            >
                              Decline request
                            </button>
                          </div>
                        ) : (
                          <div className="space-y-4 rounded-xl border border-green-200 bg-green-50/50 p-4">
                            <div>
                              <h4 className="font-semibold text-gray-900">
                                Approve custom-date request
                              </h4>

                              <p className="mt-1 text-xs text-gray-500">
                                Set the final departure dates, capacity
                                and price. The traveler must accept the
                                final policy and complete payment.
                              </p>
                            </div>

                            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                              <div>
                                <label
                                  htmlFor={`start-${booking._id}`}
                                  className="mb-1.5 block text-sm font-medium text-gray-700"
                                >
                                  Departure start
                                </label>

                                <input
                                  id={`start-${booking._id}`}
                                  type="datetime-local"
                                  value={approvalStartTime}
                                  onChange={(event) =>
                                    setApprovalStartTime(
                                      event.target.value
                                    )
                                  }
                                  className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2.5 text-sm outline-none focus:border-green-600 focus:ring-2 focus:ring-green-100"
                                />
                              </div>

                              <div>
                                <label
                                  htmlFor={`end-${booking._id}`}
                                  className="mb-1.5 block text-sm font-medium text-gray-700"
                                >
                                  Departure end
                                </label>

                                <input
                                  id={`end-${booking._id}`}
                                  type="datetime-local"
                                  value={approvalEndTime}
                                  onChange={(event) =>
                                    setApprovalEndTime(
                                      event.target.value
                                    )
                                  }
                                  className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2.5 text-sm outline-none focus:border-green-600 focus:ring-2 focus:ring-green-100"
                                />
                              </div>

                              <div>
                                <label
                                  htmlFor={`capacity-${booking._id}`}
                                  className="mb-1.5 block text-sm font-medium text-gray-700"
                                >
                                  Departure capacity
                                </label>

                                <input
                                  id={`capacity-${booking._id}`}
                                  type="number"
                                  min={booking.participants}
                                  max={500}
                                  step={1}
                                  value={approvalCapacity}
                                  onChange={(event) =>
                                    setApprovalCapacity(
                                      event.target.value
                                    )
                                  }
                                  className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2.5 text-sm outline-none focus:border-green-600 focus:ring-2 focus:ring-green-100"
                                />

                                <p className="mt-1 text-xs text-gray-500">
                                  Minimum {booking.participants} seats
                                  required.
                                </p>
                              </div>

                              <div>
                                <label
                                  htmlFor={`price-${booking._id}`}
                                  className="mb-1.5 block text-sm font-medium text-gray-700"
                                >
                                  Price per participant
                                </label>

                                <input
                                  id={`price-${booking._id}`}
                                  type="number"
                                  min="0.01"
                                  step="0.01"
                                  value={approvalPrice}
                                  onChange={(event) =>
                                    setApprovalPrice(
                                      event.target.value
                                    )
                                  }
                                  className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2.5 text-sm outline-none focus:border-green-600 focus:ring-2 focus:ring-green-100"
                                />
                              </div>
                            </div>

                            <div>
                              <label
                                htmlFor={`reason-${booking._id}`}
                                className="mb-1.5 block text-sm font-medium text-gray-700"
                              >
                                Review note (optional)
                              </label>

                              <textarea
                                id={`reason-${booking._id}`}
                                rows={3}
                                maxLength={1000}
                                value={approvalReason}
                                onChange={(event) =>
                                  setApprovalReason(
                                    event.target.value
                                  )
                                }
                                placeholder="Add a note about this custom booking offer..."
                                className="w-full resize-y rounded-lg border border-gray-300 bg-white px-3 py-2.5 text-sm outline-none focus:border-green-600 focus:ring-2 focus:ring-green-100"
                              />
                            </div>

                            <div className="flex flex-col gap-2 sm:flex-row">
                              <button
                                type="button"
                                onClick={() =>
                                  handleApproveBooking(booking)
                                }
                                disabled={
                                  isProcessing || actionLoading
                                }
                                className="rounded-lg bg-green-700 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-green-800 disabled:cursor-not-allowed disabled:opacity-60"
                              >
                                {isProcessing
                                  ? "Approving..."
                                  : "Approve request"}
                              </button>

                              <button
                                type="button"
                                onClick={closeApprovalForm}
                                disabled={isProcessing}
                                className="rounded-lg border border-gray-300 bg-white px-5 py-2.5 text-sm font-semibold text-gray-700 transition hover:bg-gray-50 disabled:opacity-60"
                              >
                                Cancel
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    )}

                    {/* LEGACY PENDING BOOKING */}

                    {booking.status === "pending" && (
                      <div className="border-t border-gray-100 pt-4">
                        <p className="mb-3 text-xs text-gray-500">
                          This is a legacy pending booking. It can be
                          declined, but it cannot be manually confirmed.
                        </p>

                        <button
                          type="button"
                          onClick={() =>
                            handleDeclineBooking(booking._id)
                          }
                          disabled={
                            isProcessing || actionLoading
                          }
                          className="rounded-lg border border-red-200 bg-white px-4 py-2.5 text-sm font-semibold text-red-600 transition hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-60"
                        >
                          {isProcessing
                            ? "Please wait..."
                            : "Decline booking"}
                        </button>
                      </div>
                    )}

                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

// SUMMARY CARD

function SummaryCard({
  label,
  value,
  description,
}: {
  label: string;
  value: number;
  description: string;
}) {
  return (
    <div className="rounded-xl border border-gray-200 bg-white p-4 shadow-sm sm:p-5">
      <p className="text-sm font-medium text-gray-500">
        {label}
      </p>

      <p className="mt-2 text-2xl font-bold text-gray-900">
        {value.toLocaleString("en-IN")}
      </p>

      <p className="mt-1 text-xs text-gray-400">
        {description}
      </p>
    </div>
  );
}

// INFORMATION ITEM

function InfoItem({
  label,
  value,
  detail,
}: {
  label: string;
  value: string;
  detail?: string;
}) {
  return (
    <div className="min-w-0">
      <p className="text-xs font-medium uppercase tracking-wide text-gray-400">
        {label}
      </p>

      <p className="mt-1 break-words text-sm font-semibold text-gray-800">
        {value}
      </p>

      {detail && (
        <p className="mt-1 break-words text-xs text-gray-500">
          {detail}
        </p>
      )}
    </div>
  );
}
