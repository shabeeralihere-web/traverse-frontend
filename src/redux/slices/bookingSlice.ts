
import { createAsyncThunk, createSlice } from "@reduxjs/toolkit";
import type { AxiosError } from "axios";

import api from "@/lib/axios";

// TYPES

export interface ScheduledBookingData {
  bookingType?: "scheduled";
  tourId: string;
  availabilityId: string;
  participants: number;
  acceptCancellationPolicy: true;
  specialRequirements?: string;
}

export interface CustomBookingData {
  bookingType: "custom";
  tourId: string;
  participants: number;
  requestedStartTime: string;
  requestedEndTime: string;
  specialRequirements?: string;
}

export type CreateBookingData =
  | ScheduledBookingData
  | CustomBookingData;

export interface ApproveCustomBookingData {
  bookingId: string;
  startTime: string;
  endTime: string;
  capacity: number;
  pricePerParticipant: number;
  reason?: string;
}

export interface BookingTour {
  _id: string;
  title: string;
  photos?: {
    _id?: string;
    url: string;
    alt?: string;
  }[];
  destination?: {
    city?: string;
    state?: string;
    country?: string;
  };
}

export interface BookingAvailability {
  _id: string;
  startTime: string;
  endTime: string;
}

export interface BookingTraveler {
  _id: string;
  name: string;
  email: string;
}

export type BookingStatus =
  | "pending"
  | "pending_approval"
  | "pending_payment"
  | "confirmed"
  | "declined"
  | "cancelled"
  | "completed"
  | "payment_failed"
  | "expired";

export type BookingPaymentStatus =
  | "pending"
  | "paid"
  | "failed"
  | "partially_refunded"
  | "refunded";

export interface Booking {
  _id: string;

  traveler: string | BookingTraveler;
  tour: string | BookingTour;
  availability: string | BookingAvailability | null;

  participants: number;


  pricePerParticipant: number;
  currency: string;
  totalPrice: number;

  specialRequirements?: string;

  status: BookingStatus;
  paymentStatus: BookingPaymentStatus;

  bookingType?: "scheduled" | "custom";

  requestedStartTime?: string;
  requestedEndTime?: string;

  cancellationPolicyAcceptance?: {
    accepted: boolean;
    acceptedAt: string | null;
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

  paymentExpiresAt?: string | null;
  confirmedAt?: string | null;
  completedAt?: string | null;
  createdAt: string;
}

interface BookingResponse {
  success: boolean;
  message: string;
  data: Booking;
}

interface BookingsResponse {
  success: boolean;
  count?: number;
  data: Booking[];
}

interface ApiError {
  message: string;
}

interface BookingState {
  createdBooking: Booking | null;

  bookings: Booking[];
  managedBookings: Booking[];

  loading: boolean;
  bookingsLoading: boolean;
  managedBookingsLoading: boolean;

  error: string | null;
  bookingsError: string | null;
  managedBookingsError: string | null;

  actionLoading: boolean;
  actionError: string | null;
  successMessage: string | null;
}

const initialState: BookingState = {
  createdBooking: null,

  bookings: [],
  managedBookings: [],

  loading: false,
  bookingsLoading: false,
  managedBookingsLoading: false,

  error: null,
  bookingsError: null,
  managedBookingsError: null,

  actionLoading: false,
  actionError: null,
  successMessage: null,
};

// HELPER

const getErrorMessage = (
  error: unknown,
  fallback: string
): string => {
  const axiosError = error as AxiosError<ApiError>;

  return axiosError.response?.data?.message || fallback;
};

// CREATE BOOKING

export const createBooking = createAsyncThunk<
  BookingResponse,
  CreateBookingData,
  { rejectValue: string }
>(
  "booking/createBooking",
  async (bookingData, { rejectWithValue }) => {
    try {
      const response = await api.post<BookingResponse>(
        "/api/bookings",
        bookingData
      );

      return response.data;
    } catch (error) {
      return rejectWithValue(
        getErrorMessage(error, "Booking failed.")
      );
    }
  }
);

// GET MY BOOKINGS

export const getMyBookings = createAsyncThunk<
  BookingsResponse,
  void,
  { rejectValue: string }
>(
  "booking/getMyBookings",
  async (_, { rejectWithValue }) => {
    try {
      const response = await api.get<BookingsResponse>(
        "/api/bookings/my-bookings"
      );

      return response.data;
    } catch (error) {
      return rejectWithValue(
        getErrorMessage(error, "Unable to load your bookings.")
      );
    }
  }
);

// GET OPERATOR BOOKINGS

export const getOperatorBookings = createAsyncThunk<
  BookingsResponse,
  void,
  { rejectValue: string }
>(
  "booking/getOperatorBookings",
  async (_, { rejectWithValue }) => {
    try {
      const response = await api.get<BookingsResponse>(
        "/api/bookings/operator"
      );

      return response.data;
    } catch (error) {
      return rejectWithValue(
        getErrorMessage(error, "Unable to load operator bookings.")
      );
    }
  }
);

// GET ADMIN BOOKINGS

export const getAdminBookings = createAsyncThunk<
  BookingsResponse,
  void,
  { rejectValue: string }
>(
  "booking/getAdminBookings",
  async (_, { rejectWithValue }) => {
    try {
      const response = await api.get<BookingsResponse>(
        "/api/bookings/admin"
      );

      return response.data;
    } catch (error) {
      return rejectWithValue(
        getErrorMessage(error, "Unable to load all bookings.")
      );
    }
  }
);

// ACCEPT CANCELLATION POLICY

export const acceptCancellationPolicy = createAsyncThunk<
  BookingResponse,
  string,
  { rejectValue: string }
>(
  "booking/acceptCancellationPolicy",
  async (bookingId, { rejectWithValue }) => {
    try {
      const response = await api.patch<BookingResponse>(
        `/api/bookings/${bookingId}/accept-policy`,
        { acceptCancellationPolicy: true }
      );

      return response.data;
    } catch (error) {
      return rejectWithValue(
        getErrorMessage(
          error,
          "Unable to accept the cancellation policy."
        )
      );
    }
  }
);

// APPROVE CUSTOM BOOKING

export const approveCustomBooking = createAsyncThunk<
  BookingResponse,
  ApproveCustomBookingData,
  { rejectValue: string }
>(
  "booking/approveCustomBooking",
  async (
    { bookingId, ...approvalData },
    { rejectWithValue }
  ) => {
    try {
      const response = await api.patch<BookingResponse>(
        `/api/bookings/${bookingId}/approve-request`,
        approvalData
      );

      return response.data;
    } catch (error) {
      return rejectWithValue(
        getErrorMessage(
          error,
          "Unable to approve the booking request."
        )
      );
    }
  }
);

// DECLINE BOOKING

export const declineBooking = createAsyncThunk<
  BookingResponse,
  string,
  { rejectValue: string }
>(
  "booking/declineBooking",
  async (bookingId, { rejectWithValue }) => {
    try {
      const response = await api.patch<BookingResponse>(
        `/api/bookings/${bookingId}/decline`
      );

      return response.data;
    } catch (error) {
      return rejectWithValue(
        getErrorMessage(error, "Unable to decline booking.")
      );
    }
  }
);

// CANCEL BOOKING

export const cancelBooking = createAsyncThunk<
  BookingResponse,
  string,
  { rejectValue: string }
>(
  "booking/cancelBooking",
  async (bookingId, { rejectWithValue }) => {
    try {
      const response = await api.patch<BookingResponse>(
        `/api/bookings/${bookingId}/cancel`
      );

      return response.data;
    } catch (error) {
      return rejectWithValue(
        getErrorMessage(error, "Unable to cancel booking.")
      );
    }
  }
);

// UPDATE A BOOKING IN AN ARRAY

const replaceBooking = (
  bookings: Booking[],
  updatedBooking: Booking
) => {
  const index = bookings.findIndex(
    (booking) => booking._id === updatedBooking._id
  );

  if (index !== -1) {
    bookings[index] = updatedBooking;
  }
};

// SLICE

const bookingSlice = createSlice({
  name: "booking",
  initialState,

  reducers: {
    clearBookingState: (state) => {
      state.createdBooking = null;
      state.error = null;
      state.successMessage = null;
    },

    clearMyBookings: (state) => {
      state.bookings = [];
      state.bookingsError = null;
      state.bookingsLoading = false;
    },

    clearManagedBookings: (state) => {
      state.managedBookings = [];
      state.managedBookingsError = null;
      state.managedBookingsLoading = false;
      state.actionError = null;
      state.actionLoading = false;
    },

    clearBookingActionMessages: (state) => {
      state.actionError = null;
      state.successMessage = null;
    },
  },

  extraReducers: (builder) => {
    builder

      // CREATE BOOKING
      .addCase(createBooking.pending, (state) => {
        state.loading = true;
        state.error = null;
        state.successMessage = null;
        state.createdBooking = null;
      })
      .addCase(createBooking.fulfilled, (state, action) => {
        state.loading = false;
        state.createdBooking = action.payload.data;
        state.successMessage = action.payload.message;
      })
      .addCase(createBooking.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload || "Booking failed.";
      })

      // GET MY BOOKINGS
      .addCase(getMyBookings.pending, (state) => {
        state.bookingsLoading = true;
        state.bookingsError = null;
      })
      .addCase(getMyBookings.fulfilled, (state, action) => {
        state.bookingsLoading = false;
        state.bookings = action.payload.data;
      })
      .addCase(getMyBookings.rejected, (state, action) => {
        state.bookingsLoading = false;
        state.bookingsError =
          action.payload || "Unable to load your bookings.";
      })

      // GET OPERATOR BOOKINGS
      .addCase(getOperatorBookings.pending, (state) => {
        state.managedBookingsLoading = true;
        state.managedBookingsError = null;
      })
      .addCase(getOperatorBookings.fulfilled, (state, action) => {
        state.managedBookingsLoading = false;
        state.managedBookings = action.payload.data;
      })
      .addCase(getOperatorBookings.rejected, (state, action) => {
        state.managedBookingsLoading = false;
        state.managedBookingsError =
          action.payload || "Unable to load operator bookings.";
      })

      // GET ADMIN BOOKINGS
      .addCase(getAdminBookings.pending, (state) => {
        state.managedBookingsLoading = true;
        state.managedBookingsError = null;
      })
      .addCase(getAdminBookings.fulfilled, (state, action) => {
        state.managedBookingsLoading = false;
        state.managedBookings = action.payload.data;
      })
      .addCase(getAdminBookings.rejected, (state, action) => {
        state.managedBookingsLoading = false;
        state.managedBookingsError =
          action.payload || "Unable to load all bookings.";
      })

      // ACCEPT CANCELLATION POLICY
      .addCase(acceptCancellationPolicy.pending, (state) => {
        state.actionLoading = true;
        state.actionError = null;
        state.successMessage = null;
      })
      .addCase(acceptCancellationPolicy.fulfilled, (state, action) => {
        state.actionLoading = false;
        state.successMessage = action.payload.message;
        state.createdBooking = action.payload.data;

        replaceBooking(state.bookings, action.payload.data);
        replaceBooking(state.managedBookings, action.payload.data);
      })
      .addCase(acceptCancellationPolicy.rejected, (state, action) => {
        state.actionLoading = false;
        state.actionError =
          action.payload || "Unable to accept the cancellation policy.";
      })

      // APPROVE CUSTOM BOOKING
      .addCase(approveCustomBooking.pending, (state) => {
        state.actionLoading = true;
        state.actionError = null;
        state.successMessage = null;
      })
      .addCase(approveCustomBooking.fulfilled, (state, action) => {
        state.actionLoading = false;
        state.successMessage = action.payload.message;

        replaceBooking(state.managedBookings, action.payload.data);
      })
      .addCase(approveCustomBooking.rejected, (state, action) => {
        state.actionLoading = false;
        state.actionError =
          action.payload || "Unable to approve the booking request.";
      })

      // DECLINE BOOKING
      .addCase(declineBooking.pending, (state) => {
        state.actionLoading = true;
        state.actionError = null;
        state.successMessage = null;
      })
      .addCase(declineBooking.fulfilled, (state, action) => {
        state.actionLoading = false;
        state.successMessage = action.payload.message;

        replaceBooking(state.managedBookings, action.payload.data);
      })
      .addCase(declineBooking.rejected, (state, action) => {
        state.actionLoading = false;
        state.actionError =
          action.payload || "Unable to decline booking.";
      })

      // CANCEL BOOKING
      .addCase(cancelBooking.pending, (state) => {
        state.actionLoading = true;
        state.actionError = null;
        state.successMessage = null;
      })
      .addCase(cancelBooking.fulfilled, (state, action) => {
        state.actionLoading = false;
        state.successMessage = action.payload.message;

        replaceBooking(state.bookings, action.payload.data);
      })
      .addCase(cancelBooking.rejected, (state, action) => {
        state.actionLoading = false;
        state.actionError =
          action.payload || "Unable to cancel booking.";
      });
  },
});

// EXPORT ACTIONS

export const {
  clearBookingState,
  clearMyBookings,
  clearManagedBookings,
  clearBookingActionMessages,
} = bookingSlice.actions;

export default bookingSlice.reducer;
