
  "use client";

  import Image from "next/image";
  import Link from "next/link";
  import { Suspense, useEffect, useMemo, useState } from "react";
  import { useParams } from "next/navigation";
  import {
    ArrowLeft,
    Share2,
    Copy,
    MessageCircle,
  } from "lucide-react";

  import { useAppDispatch, useAppSelector } from "@/redux/hooks";

  import {
    getPublishedTourById,
    clearSelectedTour,
  } from "@/redux/slices/tourSlice";

  import {
    createBooking,
    clearBookingState,
    getMyBookings,
  } from "@/redux/slices/bookingSlice";

  import {
    getTourAvailability,
    clearAvailability,
    type TourAvailability,
  } from "@/redux/slices/availabilitySlice";

  import {
    createPaymentOrder,
    verifyPayment,
    clearPaymentState,
  } from "@/redux/slices/paymentSlice";

  import {
    getMySavedTours,
    saveTour,
    removeSavedTour,
    clearSavedTours,
  } from "@/redux/slices/savedTourSlice";

  import {
    getTourReviews,
    clearReviews,
  } from "@/redux/slices/reviewSlice";

  import type { Tour } from "@/types/tour.type";

  // RAZORPAY TYPES


  // HELPERS

  function formatPrice(
    amount: number,
    currency: Tour["price"]["currency"]
  ) {
    return new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency,
      maximumFractionDigits: 0,
    }).format(amount);
  }

  function formatActivityType(activityType: Tour["activityType"]) {
    return activityType.charAt(0).toUpperCase() + activityType.slice(1);
  }

  function formatDate(date: string) {
    return new Date(date).toLocaleDateString("en-IN", {
      weekday: "short",
      day: "numeric",
      month: "short",
      year: "numeric",
    });
  }

  function formatReviewDate(date: string) {
    return new Date(date).toLocaleDateString("en-IN", {
      day: "numeric",
      month: "short",
      year: "numeric",
    });
  }

  function formatTime(date: string) {
    return new Date(date).toLocaleTimeString("en-IN", {
      hour: "numeric",
      minute: "2-digit",
    });
  }

  function toLocalDateTimeValue(date: Date) {
    const offset = date.getTimezoneOffset() * 60000;

    return new Date(date.getTime() - offset)
      .toISOString()
      .slice(0, 16);
  }

  function loadRazorpayScript(): Promise<boolean> {
    return new Promise((resolve) => {
      if (typeof window === "undefined") {
        resolve(false);
        return;
      }

      if (window.Razorpay) {
        resolve(true);
        return;
      }

      const existingScript = document.getElementById(
        "razorpay-checkout-script"
      ) as HTMLScriptElement | null;

      if (existingScript) {
        existingScript.addEventListener(
          "load",
          () => resolve(Boolean(window.Razorpay)),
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

      script.id = "razorpay-checkout-script";
      script.src = "https://checkout.razorpay.com/v1/checkout.js";
      script.async = true;

      script.onload = () => {
        resolve(Boolean(window.Razorpay));
      };

      script.onerror = () => {
        resolve(false);
      };

      document.body.appendChild(script);
    });
  }

  function TourDetailsContent() {
    const params = useParams<{ tourId: string }>();
    const tourId = params.tourId;

    const dispatch = useAppDispatch();

    // TOUR

    const {
      selectedTour,
      isLoadingTour,
      error,
    } = useAppSelector((state) => state.tours);

    // AUTH

    const {
      user,
      isAuthenticated,
      initialized,
    } = useAppSelector((state) => state.auth);

    // AVAILABILITY

    const {
      slots,
      loading: availabilityLoading,
      error: availabilityError,
    } = useAppSelector((state) => state.availability);

    // BOOKING

    const {
      loading: bookingLoading,
      error: bookingError,
      successMessage,
      createdBooking,
    } = useAppSelector((state) => state.booking);

    // PAYMENT

    const {
      isCreatingOrder,
      isVerifyingPayment,
      error: paymentError,
    } = useAppSelector((state) => state.payment);

    // SAVED TOURS

    const { savedTours } = useAppSelector(
      (state) => state.savedTours
    );

    // REVIEWS

  const {
    reviews,
    tourSummary,
    pagination,
    loading: reviewsLoading,
    error: reviewsError,
  } = useAppSelector((state) => state.review); 


    // BOOKING FORM STATE

    const [bookingMode, setBookingMode] = useState<
      "scheduled" | "custom"
    >("scheduled");

    const [selectedAvailabilityId, setSelectedAvailabilityId] =
      useState("");

    const [participants, setParticipants] = useState(1);

    const [acceptCancellationPolicy, setAcceptCancellationPolicy] =
      useState(false);

    const [requestedStartTime, setRequestedStartTime] =
      useState("");

    const [requestedEndTime, setRequestedEndTime] =
      useState("");

    const [specialRequirements, setSpecialRequirements] =
      useState("");

    // PAYMENT FEEDBACK

    const [paymentMessage, setPaymentMessage] = useState("");
    const [paymentFeedbackError, setPaymentFeedbackError] =
      useState("");

    // FORM FEEDBACK

    const [formError, setFormError] = useState("");

    // GALLERY

    const [activeImageIndex, setActiveImageIndex] =
      useState<number | null>(null);

    // SAVED TOUR UI

    const [showSaveModal, setShowSaveModal] = useState(false);
    const [saveMessage, setSaveMessage] = useState("");
    const [saveLoading, setSaveLoading] = useState(false);

    // SOCIAL SHARING

  const [showShareOptions, setShowShareOptions] = useState(false);
  const [shareMessage, setShareMessage] = useState("");

    // ACCOUNT PERMISSIONS

    const canBook =
      initialized &&
      isAuthenticated &&
      user?.role === "traveler";

    const isGuest =
      initialized && !isAuthenticated;

    const isRestrictedUser =
      initialized &&
      isAuthenticated &&
      user?.role !== "traveler";

    const isSaved = savedTours.some(
      (item) => item._id === tourId
    );

    const minimumDateTime = useMemo(
      () => toLocalDateTimeValue(new Date()),
      []
    );

    // AVAILABLE DEPARTURES

    const availableSlots = useMemo(() => {
      const now = Date.now();

      return slots
        .filter((slot) => {
          const remainingSeats =
            slot.capacity - slot.bookedCount;

          return (
            slot.status === "scheduled" &&
            new Date(slot.startTime).getTime() > now &&
            remainingSeats > 0
          );
        })
        .sort(
          (a, b) =>
            new Date(a.startTime).getTime() -
            new Date(b.startTime).getTime()
        );
    }, [slots]);

    const selectedSlot = useMemo(
      () =>
        availableSlots.find(
          (slot) => slot._id === selectedAvailabilityId
        ) || null,
      [availableSlots, selectedAvailabilityId]
    );

    const remainingSeats = selectedSlot
      ? selectedSlot.capacity - selectedSlot.bookedCount
      : 0;

    const bookingSubmitted =
      createdBooking?.bookingType === "custom" &&
      createdBooking.status === "pending_approval";

    const scheduledBookingPendingPayment =
      createdBooking?.bookingType === "scheduled" &&
      createdBooking.status === "pending_payment";

    const paymentInProgress =
      isCreatingOrder || isVerifyingPayment;

    const minimumSlotPrice = selectedSlot
      ? selectedSlot.priceOverride ?? selectedTour?.price.amount ?? 0
      : 0;

    const scheduledTotalPrice =
      minimumSlotPrice * participants;

    // LOAD TOUR

    useEffect(() => {
      dispatch(clearSelectedTour());
      dispatch(getPublishedTourById(tourId));

      return () => {
        dispatch(clearSelectedTour());
      };
    }, [dispatch, tourId]);

    // LOAD AVAILABLE DEPARTURES

    useEffect(() => {
      dispatch(clearAvailability());
      dispatch(getTourAvailability(tourId));

      return () => {
        dispatch(clearAvailability());
      };
    }, [dispatch, tourId]);

    // LOAD PUBLIC TOUR REVIEWS

  useEffect(() => {
    dispatch(clearReviews());

    dispatch(
      getTourReviews({
        tourId,
        page: 1,
        limit: 10,
      })
    );

    return () => {
      dispatch(clearReviews());
    };
  }, [dispatch, tourId]);

    // SELECT FIRST AVAILABLE DEPARTURE

    useEffect(() => {
      if (!availableSlots.length) {
        setSelectedAvailabilityId("");
        return;
      }

      const currentSelectionExists = availableSlots.some(
        (slot) => slot._id === selectedAvailabilityId
      );

      if (!currentSelectionExists) {
        setSelectedAvailabilityId(availableSlots[0]._id);
      }
    }, [availableSlots, selectedAvailabilityId]);

    // LOAD SAVED TOURS

    useEffect(() => {
      if (!initialized) return;

      if (isAuthenticated && user?.role === "traveler") {
        dispatch(getMySavedTours());
      } else {
        dispatch(clearSavedTours());
      }
    }, [dispatch, initialized, isAuthenticated, user?.role]);

    // RESET BOOKING AND PAYMENT STATE

    useEffect(() => {
      dispatch(clearBookingState());
      dispatch(clearPaymentState());

      setBookingMode("scheduled");
      setSelectedAvailabilityId("");
      setRequestedStartTime("");
      setRequestedEndTime("");
      setParticipants(1);
      setAcceptCancellationPolicy(false);
      setSpecialRequirements("");

      setFormError("");
      setPaymentMessage("");
      setPaymentFeedbackError("");

      return () => {
        dispatch(clearBookingState());
        dispatch(clearPaymentState());
      };
    }, [dispatch, tourId]);

    // GALLERY KEYBOARD CONTROLS

    useEffect(() => {
      if (activeImageIndex === null) return;

      const handleKeyDown = (event: KeyboardEvent) => {
        if (event.key === "Escape") {
          setActiveImageIndex(null);
        }

        if (event.key === "ArrowRight") {
          setActiveImageIndex((current) =>
            current === null
              ? null
              : (current + 1) % (selectedTour?.photos.length || 1)
          );
        }

        if (event.key === "ArrowLeft") {
          setActiveImageIndex((current) =>
            current === null
              ? null
              : (
                  current -
                  1 +
                  (selectedTour?.photos.length || 1)
                ) % (selectedTour?.photos.length || 1)
          );
        }
      };

      window.addEventListener("keydown", handleKeyDown);

      return () => {
        window.removeEventListener("keydown", handleKeyDown);
      };
    }, [activeImageIndex, selectedTour?.photos.length]);

    // GALLERY ACTIONS

    const openImage = (index: number) => {
      setActiveImageIndex(index);
    };

    const showPreviousImage = () => {
      setActiveImageIndex((current) => {
        if (current === null || !selectedTour?.photos.length) {
          return null;
        }

        return (
          current - 1 + selectedTour.photos.length
        ) % selectedTour.photos.length;
      });
    };

    const showNextImage = () => {
      setActiveImageIndex((current) => {
        if (current === null || !selectedTour?.photos.length) {
          return null;
        }

        return (current + 1) % selectedTour.photos.length;
      });
    };

    // CLEAR FORM FEEDBACK

    const clearFormFeedback = () => {
      setFormError("");
      setPaymentFeedbackError("");
      setPaymentMessage("");
    };

    // BOOKING MODE

    const handleBookingModeChange = (
      mode: "scheduled" | "custom"
    ) => {
      setBookingMode(mode);
      clearFormFeedback();
    };

    // CUSTOM DATE HANDLERS

    const handleStartDateChange = (value: string) => {
      setRequestedStartTime(value);
      clearFormFeedback();

      dispatch(clearBookingState());

      if (
        requestedEndTime &&
        value &&
        new Date(requestedEndTime) <= new Date(value)
      ) {
        setRequestedEndTime("");
      }
    };

    const handleEndDateChange = (value: string) => {
      setRequestedEndTime(value);
      clearFormFeedback();

      dispatch(clearBookingState());
    };

    // SOCIAL SHARING

  const handleNativeShare = async () => {
    const shareUrl = window.location.href;

    if (navigator.share) {
      try {
        await navigator.share({
          title: selectedTour?.title || "Explore this tour on Traverse",
          text: `Check out this experience on Traverse!`,
          url: shareUrl,
        });

        setShowShareOptions(false);
      } catch (error) {
        if (error instanceof Error && error.name !== "AbortError") {
          setShareMessage("Unable to open the share menu.");
        }
      }
    } else {
      setShareMessage("Native sharing is not supported in this browser.");
    }
  };

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setShareMessage("Tour link copied successfully.");
      setShowShareOptions(false);
    } catch {
      setShareMessage("Unable to copy the link. Please copy the page URL manually.");
    }
  };

    // SAVE OR REMOVE TOUR

    const handleSaveTour = async () => {
      if (!initialized) return;

      if (!isAuthenticated) {
        setShowSaveModal(true);
        return;
      }

      if (user?.role !== "traveler") {
        setSaveMessage("Only traveler accounts can save tours.");
        return;
      }

      if (saveLoading) return;

      setSaveLoading(true);
      setSaveMessage("");

      try {
        if (isSaved) {
          await dispatch(removeSavedTour(tourId)).unwrap();

          setSaveMessage(
            "Tour removed from your saved tours."
          );
        } else {
          await dispatch(saveTour(tourId)).unwrap();

          setSaveMessage("Tour saved successfully.");
        }
      } catch (error) {
        setSaveMessage(
          typeof error === "string"
            ? error
            : "Unable to update saved tours."
        );
      } finally {
        setSaveLoading(false);
      }
    };

    // OPEN RAZORPAY CHECKOUT

    const openRazorpayCheckout = async (
      bookingId: string
    ) => {
      setPaymentMessage("");
      setPaymentFeedbackError("");

      try {
        // Ask backend to create or retrieve the Razorpay order.

        const orderResponse = await dispatch(
          createPaymentOrder({ bookingId })
        ).unwrap();

        const order = orderResponse.data;

        // Load Razorpay Checkout script.

        const scriptLoaded = await loadRazorpayScript();

        if (!scriptLoaded || !window.Razorpay) {
          setPaymentFeedbackError(
            "Unable to load the payment gateway. Please try again."
          );

          return;
        }

        const RazorpayCheckout = window.Razorpay;

        // Open Razorpay Checkout.

        const checkout = new RazorpayCheckout({
          key: order.keyId,
          amount: order.amount,
          currency: order.currency,
          name: "Traverse",
          description: "Tour booking payment",
          order_id: order.orderId,

          prefill: {
            name: order.traveler.name,
            email: order.traveler.email,
          },

          theme: {
            color: "#245b3b",
          },

          modal: {
            ondismiss: () => {
              setPaymentMessage(
                "Payment was not completed. Your booking is still awaiting payment. You can try again."
              );
            },
          },

          // Razorpay sends these values after checkout.

          handler: async (response) => {
            try {
              setPaymentMessage(
                "Payment received. Verifying your payment..."
              );

              setPaymentFeedbackError("");

              const verification = await dispatch(
                verifyPayment({
                  razorpay_order_id:
                    response.razorpay_order_id,
                  razorpay_payment_id:
                    response.razorpay_payment_id,
                  razorpay_signature:
                    response.razorpay_signature,
                })
              ).unwrap();

              const result = verification.data;

              // Captured payment that could not confirm booking.

              if ("refund" in result) {
                setPaymentMessage(verification.message);

                setPaymentFeedbackError(
                  result.refund.message
                );

                return;
              }

              // Booking confirmed by backend.

              if (
                result.status === "confirmed" &&
                result.paymentStatus === "paid"
              ) {
                setPaymentMessage(
                  "Payment successful! Your booking is confirmed."
                );

                setPaymentFeedbackError("");

                dispatch(getTourAvailability(tourId));
                dispatch(getMyBookings());

                return;
              }

              setPaymentMessage(verification.message);

              setPaymentFeedbackError(
                "Your payment has not resulted in a confirmed booking. Please check your bookings before trying again."
              );
            } catch (error) {
              setPaymentFeedbackError(
                typeof error === "string"
                  ? error
                  : "Payment verification failed. Please check your booking status before retrying."
              );

              setPaymentMessage("");
            }
          },
        });

        checkout.open();
      } catch (error) {
        setPaymentFeedbackError(
          typeof error === "string"
            ? error
            : "Unable to start payment. Please try again."
        );
      }
    };

    // SCHEDULED BOOKING

    const handleScheduledBooking = async () => {
      if (!canBook || !selectedTour) return;

      clearFormFeedback();

      if (!selectedSlot) {
        setFormError("Please select an available departure.");
        return;
      }

      if (minimumSlotPrice <= 0) {
        setFormError(
          "This tour does not have a valid paid price and cannot be booked."
        );
        return;
      }

      if (remainingSeats < participants) {
        setFormError(
          "There are not enough remaining seats for your selected group."
        );
        return;
      }

      if (!acceptCancellationPolicy) {
        setFormError(
          "Please accept the cancellation policy before continuing."
        );
        return;
      }

      if (
        !Number.isInteger(participants) ||
        participants < 1 ||
        participants > 100
      ) {
        setFormError("Please select between 1 and 100 guests.");
        return;
      }

      try {
        let bookingId: string;

        // If a scheduled booking already exists in pending_payment,
        // reuse it instead of creating another booking.

        if (scheduledBookingPendingPayment && createdBooking) {
          bookingId = createdBooking._id;
        } else {
          const bookingResponse = await dispatch(
            createBooking({
              bookingType: "scheduled",
              tourId: selectedTour._id,
              availabilityId: selectedSlot._id,
              participants,
              acceptCancellationPolicy: true,
              ...(specialRequirements.trim()
                ? {
                    specialRequirements:
                      specialRequirements.trim(),
                  }
                : {}),
            })
          ).unwrap();

          bookingId = bookingResponse.data._id;
        }

        // Immediately continue to payment.

        await openRazorpayCheckout(bookingId);

        // Refresh availability after booking creation.

        dispatch(getTourAvailability(selectedTour._id));
      } catch (error) {
        setFormError(
          typeof error === "string"
            ? error
            : "Unable to create your booking. Please try again."
        );
      }
    };

    // CUSTOM BOOKING REQUEST

    const handleCustomBooking = async () => {
      if (!canBook || !selectedTour) return;

      clearFormFeedback();

      if (!requestedStartTime || !requestedEndTime) {
        setFormError(
          "Please select your preferred start and end date/time."
        );

        return;
      }

      const startDate = new Date(requestedStartTime);
      const endDate = new Date(requestedEndTime);
      const now = new Date();

      if (
        Number.isNaN(startDate.getTime()) ||
        Number.isNaN(endDate.getTime())
      ) {
        setFormError("Please enter valid dates and times.");
        return;
      }

      if (startDate <= now) {
        setFormError(
          "Your preferred start date and time must be in the future."
        );

        return;
      }

      if (endDate <= startDate) {
        setFormError(
          "The end date and time must be after the start date and time."
        );

        return;
      }

      if (
        !Number.isInteger(participants) ||
        participants < 1 ||
        participants > 100
      ) {
        setFormError("Please select between 1 and 100 guests.");
        return;
      }

      if (selectedTour.price.amount <= 0) {
        setFormError(
          "This tour does not have a valid paid price and cannot be requested."
        );

        return;
      }

      try {
        await dispatch(
          createBooking({
            bookingType: "custom",
            tourId: selectedTour._id,
            participants,
            requestedStartTime: startDate.toISOString(),
            requestedEndTime: endDate.toISOString(),

            ...(specialRequirements.trim()
              ? {
                  specialRequirements:
                    specialRequirements.trim(),
                }
              : {}),
          })
        ).unwrap();

        // No payment here.
        // The operator must approve the request first.
      } catch (error) {
        setFormError(
          typeof error === "string"
            ? error
            : "Unable to submit your booking request. Please try again."
        );
      }
    };

    // SUBMIT CURRENT BOOKING MODE

    const handleBooking = () => {
      if (bookingLoading || paymentInProgress) return;

      if (bookingMode === "scheduled") {
        void handleScheduledBooking();
      } else {
        void handleCustomBooking();
      }
    };

    // LOADING SCREEN

    if (isLoadingTour) {
      return (
        <main className="min-h-screen bg-white px-5 py-20">
          <div className="mx-auto max-w-6xl">
            <div className="h-8 w-48 animate-pulse rounded-lg bg-gray-100" />
            <div className="mt-8 h-80 animate-pulse rounded-2xl bg-gray-100" />
            <div className="mt-6 h-6 w-72 animate-pulse rounded bg-gray-100" />
          </div>
        </main>
      );
    }

    // TOUR NOT FOUND

    if (error || !selectedTour || selectedTour._id !== tourId) {
      return (
        <main className="flex min-h-[65vh] items-center justify-center bg-white px-5">
          <div className="max-w-md text-center">
            <h1 className="text-2xl font-semibold tracking-tight text-[#203b2a]">
              Tour not found
            </h1>

            <p className="mt-3 text-sm leading-6 text-gray-500">
              {error ||
                "This tour is unavailable or may have been removed."}
            </p>

            <Link
              href="/tours"
              className="mt-5 inline-flex items-center gap-2 text-sm font-medium text-gray-500 transition hover:text-[#245b3b]"
            >
              <ArrowLeft size={17} strokeWidth={1.8} />
              Explore tours
            </Link>
          </div>
        </main>
      );
    }

    const tour = selectedTour;
    const photos = tour.photos || [];

    const location = [
      tour.destination.city,
      tour.destination.state,
      tour.destination.country,
    ]
      .filter(Boolean)
      .join(", ");

    const activePhoto =
      activeImageIndex !== null
        ? photos[activeImageIndex]
        : null;

    const canSubmitScheduled =
      canBook &&
      Boolean(selectedSlot) &&
      acceptCancellationPolicy &&
      minimumSlotPrice > 0 &&
      remainingSeats >= participants;

    const canSubmitCustom =
      canBook &&
      Boolean(requestedStartTime) &&
      Boolean(requestedEndTime) &&
      tour.price.amount > 0;

    return (
      <main className="min-h-screen bg-white pb-20">
        <div className="mx-auto max-w-7xl px-5 pt-7 sm:px-8 sm:pt-10">
          <Link
            href="/tours"
            className="inline-flex items-center gap-2 text-sm font-medium text-gray-500 transition hover:text-[#245b3b]"
          >
            <ArrowLeft size={17} strokeWidth={1.8} />
            Explore tours
          </Link>

    

  {/* HEADING */}

  <section className="mb-7 mt-7">
    <div className="mb-3 flex flex-wrap items-center gap-3">
      <span className="rounded-full bg-[#edf5ef] px-3 py-1.5 text-xs font-semibold text-[#245b3b]">
        {formatActivityType(tour.activityType)}
      </span>

      <span className="text-sm text-gray-500">
        {tour.durationHours} hours
      </span>
    </div>

    <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
      <div className="min-w-0 flex-1">
        <h1 className="max-w-4xl break-words text-3xl font-semibold leading-tight tracking-tight text-[#203b2a] sm:text-4xl lg:text-[42px]">
          {tour.title}
        </h1>

        <p className="mt-3 flex items-center gap-2 text-sm text-gray-500">
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            className="h-4 w-4 shrink-0"
          >
            <path d="M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0Z" />
            <circle cx="12" cy="10" r="2.5" />
          </svg>

          {location}
        </p>
      </div>

      <div className="flex w-full shrink-0 items-center gap-2 sm:w-auto sm:justify-end">
        <div className="relative min-w-0 flex-1 sm:flex-none">
          <button
            type="button"
            onClick={() => {
              setShowShareOptions((current) => !current);
              setShareMessage("");
            }}
            aria-expanded={showShareOptions}
            aria-haspopup="true"
            aria-label="Share this tour"
            className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-full border border-gray-200 px-4 py-2.5 text-sm font-semibold text-[#203b2a] transition hover:border-[#245b3b] hover:bg-[#f7faf7] sm:w-auto"
          >
            <Share2 size={17} strokeWidth={1.8} />
            Share
          </button>

          {showShareOptions && (
            <div className="absolute left-0 right-auto top-full z-50 mt-2 w-[min(22rem,calc(100vw-2rem))] rounded-xl border border-gray-100 bg-white p-2 shadow-lg sm:left-auto sm:right-0 sm:w-60">
              <button
                type="button"
                onClick={handleNativeShare}
                className="flex min-h-12 w-full items-center gap-3 rounded-lg px-3 py-3 text-left text-sm text-gray-700 transition hover:bg-gray-50"
              >
                <Share2 size={18} className="shrink-0" />
                Share using device
              </button>

              <button
                type="button"
                onClick={handleCopyLink}
                className="flex min-h-12 w-full items-center gap-3 rounded-lg px-3 py-3 text-left text-sm text-gray-700 transition hover:bg-gray-50"
              >
                <Copy size={18} className="shrink-0" />
                Copy link
              </button>

              <button
                type="button"
                onClick={() => {
                  const shareUrl = window.location.href;
                  const shareText = `Check out ${tour.title} on Traverse: ${shareUrl}`;

                  window.open(
                    `https://wa.me/?text=${encodeURIComponent(shareText)}`,
                    "_blank",
                    "noopener,noreferrer"
                  );

                  setShowShareOptions(false);
                }}
                className="flex min-h-12 w-full items-center gap-3 rounded-lg px-3 py-3 text-left text-sm text-gray-700 transition hover:bg-gray-50"
              >
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#25D366]">
                  <svg
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="white"
                    strokeWidth="1.7"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    className="h-5 w-5"
                  >
                    <path d="M20.1 3.9A10 10 0 0 0 3.7 16.1L2.5 21.5l5.5-1.2A10 10 0 1 0 20.1 3.9Z" />
                    <path d="M8.5 7.8c.2-.4.4-.4.7-.4h.5c.2 0 .4.1.5.4l.8 1.8c.1.2.1.4-.1.6l-.6.7c-.2.2-.2.4 0 .7.5.9 1.2 1.6 2.1 2.1.2.1.5.1.7-.1l.7-.8c.2-.2.4-.2.6-.1l1.8.8c.3.1.4.3.4.5 0 .3-.2 1.1-.6 1.5-.4.4-1 .7-1.7.7-.8 0-1.8-.3-3.1-1.1-1.7-1-2.8-2.5-3.1-3.1-.3-.6-.8-1.6-.8-2.5 0-.9.4-1.5.7-1.8Z" />
                  </svg>
                </span>
                WhatsApp
              </button>

              <button
                type="button"
                onClick={() => {
                  const shareUrl = window.location.href;

                  window.open(
                    `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(shareUrl)}`,
                    "_blank",
                    "noopener,noreferrer"
                  );

                  setShowShareOptions(false);
                }}
                className="flex min-h-12 w-full items-center gap-3 rounded-lg px-3 py-3 text-left text-sm text-gray-700 transition hover:bg-gray-50"
              >
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-sm bg-[#1877F2] text-sm font-bold text-white">
                  f
                </span>
                Facebook
              </button>
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={handleSaveTour}
          disabled={!initialized || saveLoading}
          aria-label={
            isSaved ? "Remove from saved tours" : "Save tour"
          }
          aria-pressed={isSaved}
          className="inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-full border border-gray-200 px-4 py-2.5 text-sm font-semibold text-[#203b2a] transition hover:border-[#245b3b] hover:bg-[#f7faf7] disabled:cursor-not-allowed disabled:opacity-60 sm:flex-none sm:px-5"
        >
          <svg
            viewBox="0 0 24 24"
            fill={isSaved ? "#245b3b" : "none"}
            stroke={isSaved ? "#245b3b" : "currentColor"}
            strokeWidth="1.8"
            className="h-5 w-5 shrink-0"
          >
            <path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8l1.1 1.1L12 21l7.8-7.5 1.1-1.1a5.5 5.5 0 0 0-.1-7.8Z" />
          </svg>

          {saveLoading
            ? "Updating..."
            : isSaved
              ? "Saved"
              : "Save tour"}
        </button>
      </div>
    </div>

    {shareMessage && (
      <p
        className="mt-3 text-left text-xs text-[#477b5b] sm:text-right"
        role="status"
      >
        {shareMessage}
      </p>
    )}

    {saveMessage && (
      <p className="mt-3 text-sm text-[#477b5b]" role="status">
        {saveMessage}
      </p>
    )}
  </section>

          {/* PHOTO GALLERY */}

          <section aria-label="Tour photos">
            {photos.length > 0 ? (
              <div
                className={`grid gap-2 overflow-hidden rounded-2xl ${
                  photos.length === 1
                    ? "grid-cols-1"
                    : photos.length === 2
                      ? "grid-cols-1 sm:grid-cols-2"
                      : photos.length === 3
                        ? "grid-cols-1 sm:grid-cols-2"
                        : "grid-cols-1 sm:grid-cols-2 lg:grid-cols-4"
                }`}
              >
                {photos.slice(0, 5).map((photo, index) => {
                  const isLastVisible = index === 4;
                  const extraImages = photos.length - 5;

                  const imageLayout =
                    photos.length === 1
                      ? "aspect-[16/7]"
                      : photos.length === 2
                        ? "aspect-[4/3]"
                        : photos.length === 3
                          ? index === 0
                            ? "aspect-[4/3] sm:row-span-2 sm:aspect-auto"
                            : "aspect-[4/3]"
                          : index === 0
                            ? "aspect-[4/3] sm:col-span-2 sm:row-span-2 sm:aspect-auto sm:min-h-[420px]"
                            : "aspect-[4/3]";

                  return (
                    <button
                      key={photo._id || photo.publicId || index}
                      type="button"
                      onClick={() => openImage(index)}
                      aria-label={`View image ${index + 1} of ${photos.length}`}
                      className={`group relative block w-full overflow-hidden bg-gray-100 text-left ${imageLayout}`}
                    >
                      <Image
                        src={photo.url}
                        alt={photo.alt || tour.title}
                        fill
                        unoptimized
                        priority={index === 0}
                        loading={index === 0 ? "eager" : "lazy"}
                        sizes={
                          index === 0
                            ? "(max-width: 640px) 100vw, 50vw"
                            : "(max-width: 1024px) 50vw, 25vw"
                        }
                        className="object-cover transition duration-500 group-hover:scale-[1.04]"
                      />

                      <span className="absolute inset-0 bg-black/0 transition group-hover:bg-black/10" />

                      {isLastVisible && extraImages > 0 && (
                        <span className="absolute inset-0 flex items-center justify-center bg-black/55 text-white transition group-hover:bg-black/65">
                          <span className="text-center">
                            <span className="block text-3xl font-semibold">
                              +{extraImages}
                            </span>

                            <span className="mt-1 block text-sm font-medium">
                              View all photos
                            </span>
                          </span>
                        </span>
                      )}

                      <span className="absolute bottom-3 right-3 rounded-full bg-black/45 px-3 py-1.5 text-xs font-medium text-white opacity-0 backdrop-blur-sm transition group-hover:opacity-100">
                        View photo
                      </span>
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="flex aspect-[16/7] items-center justify-center rounded-2xl bg-gray-100 text-sm text-gray-400">
                No images available
              </div>
            )}

            {photos.length > 0 && (
              <button
                type="button"
                onClick={() => openImage(0)}
                className="mt-3 text-xs font-semibold text-[#477b5b] transition hover:text-[#245b3b]"
              >
                View all {photos.length} photos →
              </button>
            )}
          </section>

          {/* MAIN CONTENT */}

          <div className="mt-12 grid grid-cols-1 gap-12 lg:grid-cols-[minmax(0,1fr)_380px] lg:gap-16">
            <div className="min-w-0">
              {/* ABOUT */}

              <section className="border-b border-gray-100 pb-9">
                <h2 className="text-2xl font-semibold tracking-tight text-[#203b2a]">
                  About this experience
                </h2>

                <p className="mt-5 whitespace-pre-line text-[15px] leading-8 text-gray-600">
                  {tour.description}
                </p>
              </section>

              {/* HIGHLIGHTS */}

              {tour.highlights.length > 0 && (
                <section className="border-b border-gray-100 py-9">
                  <h2 className="text-2xl font-semibold tracking-tight text-[#203b2a]">
                    Experience highlights
                  </h2>

                  <div className="mt-6 grid gap-5 sm:grid-cols-2">
                    {tour.highlights.map((highlight, index) => (
                      <div key={index} className="flex items-start gap-3">
                        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#edf5ef] text-sm text-[#245b3b]">
                          ✓
                        </span>

                        <p className="pt-1 text-sm leading-6 text-gray-600">
                          {highlight}
                        </p>
                      </div>
                    ))}
                  </div>
                </section>
              )}

              {/* ITINERARY */}

              {tour.itinerary.length > 0 && (
                <section className="border-b border-gray-100 py-9">
                  <h2 className="text-2xl font-semibold tracking-tight text-[#203b2a]">
                    Your itinerary
                  </h2>

                  <p className="mt-2 text-sm text-gray-500">
                    Here's what you can expect during your experience.
                  </p>

                  <div className="mt-7 space-y-7">
                    {tour.itinerary.map((item, index) => (
                      <div key={index} className="flex gap-5">
                        <div className="flex flex-col items-center">
                          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#edf5ef] text-sm font-semibold text-[#245b3b]">
                            {index + 1}
                          </span>

                          {index !== tour.itinerary.length - 1 && (
                            <div className="mt-2 h-full w-px bg-gray-200" />
                          )}
                        </div>

                        <div className="pb-2">
                          <h3 className="text-base font-semibold text-[#203b2a]">
                            {item.title}
                          </h3>

                          <p className="mt-2 text-sm leading-7 text-gray-600">
                            {item.description}
                          </p>

                          <p className="mt-3 text-xs font-medium text-[#477b5b]">
                            Duration: {item.duration}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                </section>
              )}

              {/* INCLUSIONS AND EXCLUSIONS */}

              <section className="border-b border-gray-100 py-9">
                <h2 className="text-2xl font-semibold tracking-tight text-[#203b2a]">
                  What's included
                </h2>

                <div className="mt-6 grid gap-8 sm:grid-cols-2">
                  <div>
                    <h3 className="text-sm font-semibold text-[#203b2a]">
                      Included
                    </h3>

                    <ul className="mt-4 space-y-3">
                      {tour.inclusions.map((item, index) => (
                        <li
                          key={index}
                          className="flex items-start gap-3 text-sm text-gray-600"
                        >
                          <span className="text-[#477b5b]">✓</span>
                          {item}
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div>
                    <h3 className="text-sm font-semibold text-[#203b2a]">
                      Not included
                    </h3>

                    <ul className="mt-4 space-y-3">
                      {tour.exclusions.map((item, index) => (
                        <li
                          key={index}
                          className="flex items-start gap-3 text-sm text-gray-600"
                        >
                          <span className="text-gray-400">–</span>
                          {item}
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              </section>

              {/* MEETING POINT */}

              <section className="border-b border-gray-100 py-9">
                <h2 className="text-2xl font-semibold tracking-tight text-[#203b2a]">
                  Where you'll meet
                </h2>

                <p className="mt-4 text-sm leading-7 text-gray-600">
                  {tour.meetingPoint}
                </p>

                <div className="mt-5 rounded-xl bg-[#f7faf7] p-5">
                  <p className="text-xs font-semibold uppercase tracking-wider text-[#477b5b]">
                    Location
                  </p>

                  <p className="mt-2 text-sm leading-6 text-[#203b2a]">
                    {tour.destination.address}
                  </p>
                </div>
              </section>

  {/* CUSTOMER REVIEWS */}

  <section className="border-b border-gray-100 py-9">
    <div className="flex flex-wrap items-center justify-between gap-4">
      <div>
        <h2 className="text-2xl font-semibold tracking-tight text-[#203b2a]">
          Customer reviews
        </h2>

        <p className="mt-2 text-sm text-gray-500">
          Real experiences shared by travelers.
        </p>
      </div>

      {tourSummary && tourSummary.reviewCount > 0 && (
        <div className="rounded-xl bg-[#f7faf7] px-5 py-3">
          <div className="flex items-center gap-2">
            <span className="text-xl font-bold text-[#203b2a]">
              {tourSummary.averageRating.toFixed(1)}
            </span>

            <span className="text-lg text-amber-500">
              ★★★★★
            </span>
          </div>

          <p className="mt-1 text-xs text-gray-500">
            {tourSummary.reviewCount}{" "}
            {tourSummary.reviewCount === 1 ? "review" : "reviews"}
          </p>
        </div>
      )}
    </div>

    {reviewsLoading ? (
      <div className="mt-7 space-y-4">
        {[1, 2, 3].map((item) => (
          <div
            key={item}
            className="animate-pulse rounded-xl border border-gray-100 p-5"
          >
            <div className="h-4 w-32 rounded bg-gray-100" />
            <div className="mt-3 h-3 w-24 rounded bg-gray-100" />
            <div className="mt-4 h-3 w-full rounded bg-gray-100" />
          </div>
        ))}
      </div>
    ) : reviewsError ? (
      <p className="mt-6 rounded-xl bg-red-50 p-4 text-sm text-red-700">
        {reviewsError}
      </p>
    ) : reviews.length === 0 ? (
      <div className="mt-7 rounded-xl bg-[#f7faf7] px-5 py-10 text-center">
        <div className="text-3xl text-amber-400">☆</div>

        <h3 className="mt-3 text-base font-semibold text-[#203b2a]">
          No reviews yet
        </h3>

        <p className="mt-2 text-sm text-gray-500">
          Be the first traveler to share an experience about this tour.
        </p>
      </div>
    ) : (
      <div className="mt-7 space-y-4">
        {reviews.map((review) => (
          <article
            key={review._id}
            className="rounded-xl border border-gray-100 p-5 transition hover:border-gray-200"
          >
            <div className="flex items-start justify-between gap-4">
              <div className="flex min-w-0 items-center gap-3">
                <div className="relative flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full bg-[#edf5ef] text-sm font-semibold text-[#245b3b]">
    {review.traveler.profilePhoto ? (
      <Image
        src={review.traveler.profilePhoto}
        alt={`${review.traveler.name}'s profile`}
        fill
        unoptimized
        sizes="40px"
        className="object-cover"
      />
    ) : (
      review.traveler.name?.charAt(0).toUpperCase() || "T"
    )}
  </div>

                <div className="min-w-0">
                  <h3 className="truncate text-sm font-semibold text-[#203b2a]">
                    {review.traveler.name}
                  </h3>

                  <p className="mt-1 text-xs text-gray-400">
                    {formatReviewDate(review.createdAt)}
                  </p>
                </div>
              </div>

              <div
                className="shrink-0 text-sm tracking-wide text-amber-500"
                aria-label={`${review.rating} out of 5 stars`}
              >
                {"★".repeat(review.rating)}
                <span className="text-gray-200">
                  {"★".repeat(5 - review.rating)}
                </span>
              </div>
            </div>

            {review.comment && (
              <p className="mt-4 whitespace-pre-line text-sm leading-7 text-gray-600">
                {review.comment}
              </p>
            )}
          </article>
        ))}
      </div>
    )}

   {pagination && pagination.totalPages > 1 && (
  <p className="mt-5 text-center text-xs text-gray-400">
    Showing {reviews.length} of {pagination.totalReviews} reviews
  </p>
)}
  </section>

            </div>



            {/* BOOKING PANEL */}

            <aside>
              <div className="lg:sticky lg:top-24">
                <div className="rounded-2xl border border-gray-200 bg-white p-5 shadow-[0_4px_24px_rgba(0,0,0,0.08)] sm:p-6">
                  <div className="flex items-baseline gap-2">
                    <span className="text-2xl font-semibold tracking-tight text-[#203b2a]">
                      {formatPrice(
                        tour.price.amount,
                        tour.price.currency
                      )}
                    </span>

                    <span className="text-sm text-gray-500">
                      / person
                    </span>
                  </div>

                  {/* BOOKING MODE SELECTOR */}

                  <div className="mt-5 grid grid-cols-2 rounded-xl bg-gray-100 p-1">
                    <button
                      type="button"
                      onClick={() =>
                        handleBookingModeChange("scheduled")
                      }
                      className={`rounded-lg px-3 py-2.5 text-xs font-semibold transition ${
                        bookingMode === "scheduled"
                          ? "bg-white text-[#245b3b] shadow-sm"
                          : "text-gray-500 hover:text-gray-800"
                      }`}
                    >
                      Available dates
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        handleBookingModeChange("custom")
                      }
                      className={`rounded-lg px-3 py-2.5 text-xs font-semibold transition ${
                        bookingMode === "custom"
                          ? "bg-white text-[#245b3b] shadow-sm"
                          : "text-gray-500 hover:text-gray-800"
                      }`}
                    >
                      Custom date
                    </button>
                  </div>

                  {/* SCHEDULED BOOKING */}

                  {bookingMode === "scheduled" && (
                    <div className="mt-5">
                      <h3 className="text-sm font-semibold text-[#203b2a]">
                        Choose an available departure
                      </h3>

                      <p className="mt-1 text-xs leading-5 text-gray-500">
                        Select a scheduled date and continue directly to payment.
                      </p>

                      {availabilityLoading ? (
                        <div className="mt-4 space-y-3">
                          <div className="h-16 animate-pulse rounded-xl bg-gray-100" />
                          <div className="h-16 animate-pulse rounded-xl bg-gray-100" />
                        </div>
                      ) : availabilityError ? (
                        <p className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">
                          {availabilityError}
                        </p>
                      ) : availableSlots.length > 0 ? (
                        <div className="mt-4 space-y-3">
                          {availableSlots.map((slot: TourAvailability) => {
                            const isSelected =
                              selectedAvailabilityId === slot._id;

                            const seatsLeft =
                              slot.capacity - slot.bookedCount;

                            const slotPrice =
                              slot.priceOverride ?? tour.price.amount;

                            return (
                              <button
                                key={slot._id}
                                type="button"
                                onClick={() => {
                                  setSelectedAvailabilityId(slot._id);
                                  setAcceptCancellationPolicy(false);
                                  clearFormFeedback();
                                  dispatch(clearBookingState());
                                }}
                                disabled={
                                  bookingLoading || paymentInProgress
                                }
                                className={`w-full rounded-xl border p-3 text-left transition ${
                                  isSelected
                                    ? "border-[#477b5b] bg-[#f3f8f3] ring-1 ring-[#477b5b]"
                                    : "border-gray-200 hover:border-gray-300"
                                } disabled:cursor-not-allowed disabled:opacity-60`}
                              >
                                <div className="flex items-start justify-between gap-3">
                                  <div>
                                    <p className="text-sm font-semibold text-[#203b2a]">
                                      {formatDate(slot.startTime)}
                                    </p>

                                    <p className="mt-1 text-xs text-gray-500">
                                      {formatTime(slot.startTime)}
                                      {" – "}
                                      {formatTime(slot.endTime)}
                                    </p>
                                  </div>

                                  <div className="text-right">
                                    <p className="text-sm font-semibold text-[#203b2a]">
                                      {formatPrice(
                                        slotPrice,
                                        tour.price.currency
                                      )}
                                    </p>

                                    <p className="mt-1 text-xs text-gray-500">
                                      {seatsLeft} seats left
                                    </p>
                                  </div>
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      ) : (
                        <div className="mt-4 rounded-xl bg-[#f7faf7] p-4">
                          <p className="text-sm font-medium text-[#203b2a]">
                            No scheduled departures available
                          </p>

                          <p className="mt-1 text-xs leading-5 text-gray-500">
                            You can request a custom date instead.
                          </p>

                          <button
                            type="button"
                            onClick={() =>
                              handleBookingModeChange("custom")
                            }
                            className="mt-3 text-sm font-semibold text-[#245b3b] underline underline-offset-4"
                          >
                            Request a custom date
                          </button>
                        </div>
                      )}

                      {/* SCHEDULED PARTICIPANTS */}

                      <div className="mt-5 rounded-xl border border-gray-200 p-3">
                        <label
                          htmlFor="scheduledParticipants"
                          className="block text-xs font-bold uppercase tracking-wide text-[#203b2a]"
                        >
                          Number of guests
                        </label>

                        <select
                          id="scheduledParticipants"
                          value={participants}
                          onChange={(event) => {
                            setParticipants(
                              Number(event.target.value)
                            );

                            setAcceptCancellationPolicy(false);
                            clearFormFeedback();
                            dispatch(clearBookingState());
                          }}
                          disabled={
                            bookingLoading ||
                            paymentInProgress ||
                            !selectedSlot
                          }
                          className="mt-2 w-full bg-white text-sm text-gray-700 outline-none disabled:text-gray-400"
                        >
                          {Array.from(
                            {
                              length: Math.min(
                                100,
                                selectedSlot
                                  ? remainingSeats
                                  : 0
                              ),
                            },
                            (_, index) => index + 1
                          ).map((count) => (
                            <option key={count} value={count}>
                              {count} {count === 1 ? "guest" : "guests"}
                            </option>
                          ))}
                        </select>
                      </div>

                      {/* SCHEDULED SPECIAL REQUESTS */}

                      {tour.customization?.specialRequestsEnabled !== false && (
                        <div className="mt-5">
                          <label
                            htmlFor="scheduledSpecialRequirements"
                            className="block text-sm font-semibold text-[#203b2a]"
                          >
                            Special requests
                            <span className="ml-2 text-xs font-normal text-gray-400">
                              Optional
                            </span>
                          </label>

                          <textarea
                            id="scheduledSpecialRequirements"
                            rows={3}
                            maxLength={1000}
                            value={specialRequirements}
                            onChange={(event) => {
                              setSpecialRequirements(event.target.value);
                              clearFormFeedback();
                            }}
                            disabled={
                              bookingLoading || paymentInProgress
                            }
                            placeholder="Any preferences or requirements?"
                            className="mt-2 w-full resize-y rounded-xl border border-gray-200 px-3 py-3 text-sm text-gray-700 outline-none transition placeholder:text-gray-400 focus:border-[#477b5b] focus:ring-2 focus:ring-[#edf5ef] disabled:bg-gray-50"
                          />
                        </div>
                      )}

                      {/* SCHEDULED PRICE */}

                      {selectedSlot && (
                        <div className="mt-5 border-t border-gray-100 pt-4">
                          <div className="flex items-center justify-between gap-3">
                            <span className="text-sm text-gray-600">
                              Price per guest
                            </span>

                            <span className="text-sm font-medium text-[#203b2a]">
                              {formatPrice(
                                minimumSlotPrice,
                                tour.price.currency
                              )}
                            </span>
                          </div>

                          <div className="mt-3 flex items-center justify-between gap-3">
                            <span className="text-sm text-gray-600">
                              Guests
                            </span>

                            <span className="text-sm font-medium text-[#203b2a]">
                              {participants}
                            </span>
                          </div>

                          <div className="mt-4 flex items-center justify-between gap-3 border-t border-gray-100 pt-4">
                            <span className="text-sm font-semibold text-[#203b2a]">
                              Total
                            </span>

                            <span className="text-lg font-bold text-[#203b2a]">
                              {formatPrice(
                                scheduledTotalPrice,
                                tour.price.currency
                              )}
                            </span>
                          </div>
                        </div>
                      )}

                      {/* CANCELLATION POLICY */}

                      <div className="mt-5 rounded-xl bg-[#f7faf7] p-4">
                        <p className="text-sm font-semibold text-[#203b2a]">
                          Cancellation policy
                        </p>

                        <p className="mt-2 text-xs leading-6 text-gray-600">
                          Free cancellation up to{" "}
                          {tour.cancellationPolicy.freeCancellationHours} hours
                          before the experience.
                        </p>

                        <p className="mt-1 text-xs leading-6 text-gray-600">
                          Partial refund:{" "}
                          {tour.cancellationPolicy.partialRefundPercentage}%
                          within the applicable cancellation period.
                        </p>

                        <label className="mt-4 flex cursor-pointer items-start gap-3">
                          <input
                            type="checkbox"
                            checked={acceptCancellationPolicy}
                            onChange={(event) => {
                              setAcceptCancellationPolicy(
                                event.target.checked
                              );

                              clearFormFeedback();
                            }}
                            disabled={
                              !selectedSlot ||
                              bookingLoading ||
                              paymentInProgress
                            }
                            className="mt-0.5 h-4 w-4 shrink-0 accent-[#245b3b]"
                          />

                          <span className="text-xs leading-5 text-gray-700">
                            I have read and accept the cancellation policy.
                          </span>
                        </label>
                      </div>
                    </div>
                  )}

                  {/* CUSTOM DATE BOOKING */}

                  {bookingMode === "custom" && (
                    <div className="mt-5">
                      <div className="rounded-xl bg-[#f7faf7] p-4">
                        <p className="text-sm font-semibold text-[#203b2a]">
                          Request your preferred date
                        </p>

                        <p className="mt-1 text-xs leading-5 text-gray-500">
                          Choose your preferred schedule. The operator will
                          review your request and provide the final schedule
                          and price.
                        </p>
                      </div>

                      {/* CUSTOM START */}

                      <div className="mt-5">
                        <label
                          htmlFor="requestedStartTime"
                          className="block text-sm font-semibold text-[#203b2a]"
                        >
                          Preferred start date and time
                        </label>

                        <input
                          id="requestedStartTime"
                          type="datetime-local"
                          min={minimumDateTime}
                          value={requestedStartTime}
                          onChange={(event) =>
                            handleStartDateChange(event.target.value)
                          }
                          disabled={
                            bookingSubmitted ||
                            bookingLoading
                          }
                          className="mt-2 w-full rounded-xl border border-gray-200 bg-white px-3 py-3 text-sm text-gray-700 outline-none transition focus:border-[#477b5b] focus:ring-2 focus:ring-[#edf5ef] disabled:bg-gray-50"
                        />
                      </div>

                      {/* CUSTOM END */}

                      <div className="mt-5">
                        <label
                          htmlFor="requestedEndTime"
                          className="block text-sm font-semibold text-[#203b2a]"
                        >
                          Preferred end date and time
                        </label>

                        <input
                          id="requestedEndTime"
                          type="datetime-local"
                          min={requestedStartTime || minimumDateTime}
                          value={requestedEndTime}
                          onChange={(event) =>
                            handleEndDateChange(event.target.value)
                          }
                          disabled={
                            !requestedStartTime ||
                            bookingSubmitted ||
                            bookingLoading
                          }
                          className="mt-2 w-full rounded-xl border border-gray-200 bg-white px-3 py-3 text-sm text-gray-700 outline-none transition focus:border-[#477b5b] focus:ring-2 focus:ring-[#edf5ef] disabled:bg-gray-50"
                        />

                        <p className="mt-2 text-xs leading-5 text-gray-500">
                          The final schedule can be discussed with the operator.
                        </p>
                      </div>

                      {/* CUSTOM PARTICIPANTS */}

                      <div className="mt-5 rounded-xl border border-gray-200 p-3">
                        <label
                          htmlFor="customParticipants"
                          className="block text-xs font-bold uppercase tracking-wide text-[#203b2a]"
                        >
                          Number of guests
                        </label>

                        <select
                          id="customParticipants"
                          value={participants}
                          onChange={(event) => {
                            setParticipants(Number(event.target.value));
                            clearFormFeedback();
                            dispatch(clearBookingState());
                          }}
                          disabled={
                            bookingSubmitted || bookingLoading
                          }
                          className="mt-2 w-full bg-white text-sm text-gray-700 outline-none disabled:text-gray-400"
                        >
                          {Array.from(
                            { length: 100 },
                            (_, index) => index + 1
                          ).map((count) => (
                            <option key={count} value={count}>
                              {count} {count === 1 ? "guest" : "guests"}
                            </option>
                          ))}
                        </select>
                      </div>

                      {/* CUSTOM SPECIAL REQUESTS */}

                      {tour.customization?.specialRequestsEnabled !== false && (
                        <div className="mt-5">
                          <label
                            htmlFor="customSpecialRequirements"
                            className="block text-sm font-semibold text-[#203b2a]"
                          >
                            Special requests
                            <span className="ml-2 text-xs font-normal text-gray-400">
                              Optional
                            </span>
                          </label>

                          <textarea
                            id="customSpecialRequirements"
                            rows={3}
                            maxLength={1000}
                            value={specialRequirements}
                            onChange={(event) => {
                              setSpecialRequirements(event.target.value);
                              clearFormFeedback();
                            }}
                            disabled={
                              bookingSubmitted || bookingLoading
                            }
                            placeholder="Tell the operator about your preferences..."
                            className="mt-2 w-full resize-y rounded-xl border border-gray-200 px-3 py-3 text-sm text-gray-700 outline-none transition placeholder:text-gray-400 focus:border-[#477b5b] focus:ring-2 focus:ring-[#edf5ef] disabled:bg-gray-50"
                          />

                          <p className="mt-1 text-right text-xs text-gray-400">
                            {specialRequirements.length}/1000
                          </p>
                        </div>
                      )}

                      {/* CUSTOM PRICE ESTIMATE */}

                      <div className="mt-5 border-t border-gray-100 pt-4">
                        <div className="flex items-center justify-between gap-3">
                          <span className="text-sm text-gray-600">
                            Guests
                          </span>

                          <span className="text-sm font-medium text-[#203b2a]">
                            {participants}
                          </span>
                        </div>

                        <div className="mt-3 flex items-center justify-between gap-3">
                          <span className="text-sm text-gray-600">
                            Indicative starting price
                          </span>

                          <span className="text-sm font-semibold text-[#203b2a]">
                            {formatPrice(
                              tour.price.amount * participants,
                              tour.price.currency
                            )}
                          </span>
                        </div>

                        <p className="mt-3 text-xs leading-5 text-gray-500">
                          This is an estimate. The operator will provide the
                          final price with the approved schedule.
                        </p>
                      </div>
                    </div>
                  )}

                  {/* ACCOUNT LOADING */}

                  {!initialized && (
                    <div className="mt-4 rounded-lg bg-[#f7faf7] p-3 text-center">
                      <p className="text-sm text-gray-500">
                        Checking your account...
                      </p>
                    </div>
                  )}

                  {/* FORM ERRORS */}

                  {(formError || bookingError) && (
                    <p
                      role="alert"
                      className="mt-4 rounded-lg bg-red-50 p-3 text-sm leading-6 text-red-700"
                    >
                      {formError || bookingError}
                    </p>
                  )}

                  {/* PAYMENT ERRORS */}

                  {(paymentFeedbackError || paymentError) && (
                    <p
                      role="alert"
                      className="mt-4 rounded-lg bg-red-50 p-3 text-sm leading-6 text-red-700"
                    >
                      {paymentFeedbackError || paymentError}
                    </p>
                  )}

                  {/* PAYMENT MESSAGE */}

                  {paymentMessage && (
                    <p
                      role="status"
                      className="mt-4 rounded-lg bg-[#f0f7f1] p-3 text-sm leading-6 text-[#245b3b]"
                    >
                      {paymentMessage}
                    </p>
                  )}

                  {/* CUSTOM REQUEST SUCCESS */}

                  {bookingSubmitted && (
                    <div
                      role="status"
                      className="mt-5 rounded-xl border border-green-200 bg-green-50 p-4"
                    >
                      <p className="text-sm font-semibold text-green-800">
                        Custom booking request submitted!
                      </p>

                      <p className="mt-2 text-sm leading-6 text-green-700">
                        {successMessage ||
                          "Your preferred dates have been sent to the operator."}
                      </p>

                      <div className="mt-3 border-t border-green-200 pt-3">
                        <p className="text-xs font-medium text-green-800">
                          Request status: Awaiting operator approval
                        </p>

                        <p className="mt-1 text-xs text-green-700">
                          No payment has been taken. Your seats are not
                          reserved at this stage.
                        </p>
                      </div>

                      <Link
                        href="/my-bookings"
                        className="mt-4 inline-flex text-sm font-semibold text-[#245b3b] underline underline-offset-4"
                      >
                        View my booking requests →
                      </Link>
                    </div>
                  )}

                  {/* SCHEDULED BOOKING PENDING PAYMENT */}

                  {scheduledBookingPendingPayment && (
                    <div className="mt-4 rounded-xl border border-[#e5d9b8] bg-[#fffaf0] p-3">
                      <p className="text-sm font-semibold text-[#76551d]">
                        Booking awaiting payment
                      </p>

                      <p className="mt-1 text-xs leading-5 text-[#806a42]">
                        Your departure has been reserved temporarily.
                        Complete payment to confirm your booking.
                      </p>
                    </div>
                  )}

                  {/* GUEST LOGIN */}

                  {isGuest && (
                    <Link
                      href="/login"
                      className="mt-5 block w-full rounded-full bg-[#245b3b] px-5 py-3.5 text-center text-sm font-semibold text-white transition hover:bg-[#19452d]"
                    >
                      Login to book
                    </Link>
                  )}

                  {/* RESTRICTED ACCOUNTS */}

                  {isRestrictedUser && (
                    <p className="mt-4 rounded-lg bg-gray-50 p-3 text-sm leading-6 text-gray-600">
                      Only traveler accounts can create bookings.
                      Your {user?.role} account cannot book tours.
                    </p>
                  )}

                  {/* BOOKING BUTTON */}

                  {canBook && !bookingSubmitted && (
                    <button
                      type="button"
                      onClick={handleBooking}
                      disabled={
                        bookingLoading ||
                        paymentInProgress ||
                        (
                          bookingMode === "scheduled" &&
                          !canSubmitScheduled &&
                          !scheduledBookingPendingPayment
                        ) ||
                        (
                          bookingMode === "custom" &&
                          !canSubmitCustom
                        )
                      }
                      className="mt-5 w-full rounded-full bg-[#245b3b] px-5 py-3.5 text-sm font-semibold text-white transition hover:bg-[#19452d] disabled:cursor-not-allowed disabled:bg-gray-300"
                    >
                      {bookingLoading
                        ? "Creating booking..."
                        : isCreatingOrder
                          ? "Preparing payment..."
                          : isVerifyingPayment
                            ? "Verifying payment..."
                            : bookingMode === "custom"
                              ? "Request this experience"
                              : scheduledBookingPendingPayment
                                ? "Continue to payment"
                                : "Book and pay now"}
                    </button>
                  )}

                  {/* FOOTER INFORMATION */}

                  <p className="mt-3 text-center text-xs leading-5 text-gray-400">
                    {bookingMode === "scheduled"
                      ? "Your booking is confirmed only after successful payment verification."
                      : "This is a booking request, not a confirmed reservation. Payment is required only after operator approval and your acceptance of the final offer."}
                  </p>
                </div>
              </div>
            </aside>
          </div>
        </div>

        {/* FULL-SCREEN IMAGE VIEWER */}

        {activePhoto && activeImageIndex !== null && (
          <div
            className="fixed inset-0 z-[150] flex items-center justify-center bg-black/95 px-3 py-6 sm:px-8"
            onClick={() => setActiveImageIndex(null)}
            role="dialog"
            aria-modal="true"
            aria-label="Tour photo viewer"
          >
            <button
              type="button"
              onClick={() => setActiveImageIndex(null)}
              aria-label="Close image viewer"
              className="absolute right-4 top-4 z-20 flex h-11 w-11 items-center justify-center rounded-full bg-white/10 text-2xl text-white transition hover:bg-white/20"
            >
              ×
            </button>

            <div className="absolute left-4 top-5 z-20 rounded-full bg-white/10 px-4 py-2 text-xs font-medium text-white backdrop-blur-sm">
              {activeImageIndex + 1} / {photos.length}
            </div>

            {photos.length > 1 && (
              <button
                type="button"
                onClick={(event) => {
                  event.stopPropagation();
                  showPreviousImage();
                }}
                aria-label="Previous image"
                className="absolute left-3 z-20 flex h-11 w-11 items-center justify-center rounded-full bg-white/10 text-2xl text-white transition hover:bg-white/20 sm:left-8"
              >
                ‹
              </button>
            )}

            <div
              className="relative h-[75vh] w-full max-w-6xl"
              onClick={(event) => event.stopPropagation()}
            >
              <Image
                key={activePhoto.url}
                src={activePhoto.url}
                alt={activePhoto.alt || tour.title}
                fill
                unoptimized
                priority
                sizes="100vw"
                className="object-contain"
              />
            </div>

            {photos.length > 1 && (
              <button
                type="button"
                onClick={(event) => {
                  event.stopPropagation();
                  showNextImage();
                }}
                aria-label="Next image"
                className="absolute right-3 z-20 flex h-11 w-11 items-center justify-center rounded-full bg-white/10 text-2xl text-white transition hover:bg-white/20 sm:right-8"
              >
                ›
              </button>
            )}

            <p className="absolute bottom-5 left-1/2 -translate-x-1/2 text-center text-xs text-white/70">
              {activePhoto.alt || tour.title}
            </p>
          </div>
        )}

        {/* GUEST SAVE MODAL */}

        {showSaveModal && (
          <div
            className="fixed inset-0 z-[100] flex items-center justify-center bg-black/50 px-4 py-6"
            onClick={() => setShowSaveModal(false)}
          >
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby="save-tour-title"
              className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-xl"
              onClick={(event) => event.stopPropagation()}
            >
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[#edf5ef] text-[#245b3b]">
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  className="h-6 w-6"
                >
                  <path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8l1.1 1.1L12 21l7.8-7.5 1.1-1.1a5.5 5.5 0 0 0-.1-7.8Z" />
                </svg>
              </div>

              <h2
                id="save-tour-title"
                className="mt-4 text-center text-xl font-semibold text-[#203b2a]"
              >
                Save this experience
              </h2>

              <p className="mt-2 text-center text-sm leading-6 text-gray-500">
                Login or create a traveler account to save tours and find
                them later.
              </p>

              <div className="mt-6 space-y-3">
                <Link
                  href="/login"
                  className="block w-full rounded-full bg-[#245b3b] px-5 py-3 text-center text-sm font-semibold text-white transition hover:bg-[#19452d]"
                >
                  Login
                </Link>

                <Link
                  href="/register"
                  className="block w-full rounded-full border border-gray-200 px-5 py-3 text-center text-sm font-semibold text-[#203b2a] transition hover:bg-gray-50"
                >
                  Create account
                </Link>

                <button
                  type="button"
                  onClick={() => setShowSaveModal(false)}
                  className="w-full rounded-full px-5 py-3 text-sm font-medium text-gray-500 transition hover:bg-gray-50"
                >
                  Cancel
                </button>
              </div>
            </div>
          </div>
        )}
      </main>
    );
  }

  export default function TourDetailsPage() {
    return (
      <Suspense
        fallback={
          <main className="min-h-screen bg-white px-5 py-20">
            <div className="mx-auto max-w-6xl">
              <div className="h-8 w-48 animate-pulse rounded-lg bg-gray-100" />
              <div className="mt-8 h-80 animate-pulse rounded-2xl bg-gray-100" />
            </div>
          </main>
        }
      >
        <TourDetailsContent />
      </Suspense>
    );
  }
