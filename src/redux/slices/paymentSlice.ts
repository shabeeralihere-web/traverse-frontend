
import { createAsyncThunk, createSlice } from "@reduxjs/toolkit";
import type { AxiosError } from "axios";

import api from "@/lib/axios";
import type { Booking } from "./bookingSlice";

// TYPES

export interface CreatePaymentOrderData {
  bookingId: string;
}

export interface PaymentOrder {
  keyId: string;
  orderId: string;
  amount: number;
  currency: string;
  paymentId: string;
  bookingId: string;
  expiresAt: string;
  traveler: {
    name: string;
    email: string;
  };
}

export interface RazorpayVerificationData {
  razorpay_order_id: string;
  razorpay_payment_id: string;
  razorpay_signature: string;
}

export interface RefundResult {
  refundStatus: "processed" | "processing" | "pending" | "failed";
  refundId?: string;
  message: string;
}

export interface PaymentRefundResponse {
  bookingId: string;
  bookingStatus: string;
  paymentStatus: string;
  refund: RefundResult;
}

export interface PaymentVerificationResponse {
  success: boolean;
  message: string;
  data: Booking | PaymentRefundResponse;
}

interface CreateOrderResponse {
  success: boolean;
  message: string;
  data: PaymentOrder;
}

interface ApiError {
  message: string;
}

interface PaymentState {
  order: PaymentOrder | null;
  verificationResult: PaymentVerificationResponse | null;

  isCreatingOrder: boolean;
  isVerifyingPayment: boolean;

  error: string | null;
  successMessage: string | null;
}

const initialState: PaymentState = {
  order: null,
  verificationResult: null,

  isCreatingOrder: false,
  isVerifyingPayment: false,

  error: null,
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

// 1. CREATE RAZORPAY ORDER

export const createPaymentOrder = createAsyncThunk<
  CreateOrderResponse,
  CreatePaymentOrderData,
  { rejectValue: string }
>(
  "payment/createPaymentOrder",
  async ({ bookingId }, { rejectWithValue }) => {
    try {
      const response = await api.post<CreateOrderResponse>(
        "/api/payments/create-order",
        { bookingId }
      );

      return response.data;
    } catch (error) {
      return rejectWithValue(
        getErrorMessage(
          error,
          "Unable to create payment order."
        )
      );
    }
  }
);

// 2. VERIFY RAZORPAY PAYMENT

export const verifyPayment = createAsyncThunk<
  PaymentVerificationResponse,
  RazorpayVerificationData,
  { rejectValue: string }
>(
  "payment/verifyPayment",
  async (paymentData, { rejectWithValue }) => {
    try {
      const response =
        await api.post<PaymentVerificationResponse>(
          "/api/payments/verify",
          paymentData
        );

      return response.data;
    } catch (error) {
      return rejectWithValue(
        getErrorMessage(
          error,
          "Unable to verify payment."
        )
      );
    }
  }
);

// SLICE

const paymentSlice = createSlice({
  name: "payment",
  initialState,

  reducers: {
    clearPaymentState: (state) => {
      state.order = null;
      state.verificationResult = null;
      state.error = null;
      state.successMessage = null;
      state.isCreatingOrder = false;
      state.isVerifyingPayment = false;
    },

    clearPaymentMessages: (state) => {
      state.error = null;
      state.successMessage = null;
    },

    clearPaymentOrder: (state) => {
      state.order = null;
    },
  },

  extraReducers: (builder) => {
    builder

      // CREATE PAYMENT ORDER

      .addCase(createPaymentOrder.pending, (state) => {
        state.isCreatingOrder = true;
        state.error = null;
        state.successMessage = null;
        state.verificationResult = null;
      })
      .addCase(createPaymentOrder.fulfilled, (state, action) => {
        state.isCreatingOrder = false;
        state.order = action.payload.data;
        state.successMessage = action.payload.message;
      })
      .addCase(createPaymentOrder.rejected, (state, action) => {
        state.isCreatingOrder = false;
        state.error =
          action.payload || "Unable to create payment order.";
      })

      // VERIFY PAYMENT

      .addCase(verifyPayment.pending, (state) => {
        state.isVerifyingPayment = true;
        state.error = null;
        state.successMessage = null;
      })
      .addCase(verifyPayment.fulfilled, (state, action) => {
        state.isVerifyingPayment = false;
        state.verificationResult = action.payload;
        state.successMessage = action.payload.message;
      })
      .addCase(verifyPayment.rejected, (state, action) => {
        state.isVerifyingPayment = false;
        state.error =
          action.payload || "Unable to verify payment.";
      });
  },
});

// EXPORT ACTIONS

export const {
  clearPaymentState,
  clearPaymentMessages,
  clearPaymentOrder,
} = paymentSlice.actions;

export default paymentSlice.reducer;
