
import { createAsyncThunk, createSlice } from "@reduxjs/toolkit";
import type { AxiosError } from "axios";

import api from "@/lib/axios";

// TYPES

export interface ReviewTraveler {
  _id: string;
  name: string;
  profilePhoto?: string;
}

export interface Review {
  _id: string;
  traveler: ReviewTraveler;
  tour: string;
  booking: string;
  rating: number;
  comment: string;
  createdAt: string;
  updatedAt: string;
}

export interface TourReviewSummary {
  id: string;
  title: string;
  averageRating: number;
  reviewCount: number;
}

export interface ReviewPagination {
  currentPage: number;
  totalPages: number;
  totalReviews: number;
  limit: number;
}

export interface SubmitReviewData {
  bookingId: string;
  rating: number;
  comment?: string;
}

interface SubmitReviewResponse {
  success: boolean;
  message: string;
  data: {
    review: Review;
    averageRating: number;
    reviewCount: number;
  };
}

interface GetTourReviewsResponse {
  success: boolean;
  data: {
    tour: TourReviewSummary;
    reviews: Review[];
    pagination: ReviewPagination;
  };
}

interface ApiError {
  message: string;
}

interface ReviewState {
  reviews: Review[];
  tourSummary: TourReviewSummary | null;
  pagination: ReviewPagination | null;

  loading: boolean;
  submitting: boolean;

  error: string | null;
  submitError: string | null;
  successMessage: string | null;
}

const initialState: ReviewState = {
  reviews: [],
  tourSummary: null,
  pagination: null,

  loading: false,
  submitting: false,

  error: null,
  submitError: null,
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

// SUBMIT REVIEW

export const submitReview = createAsyncThunk<
  SubmitReviewResponse,
  SubmitReviewData,
  { rejectValue: string }
>(
  "review/submitReview",
  async (reviewData, { rejectWithValue }) => {
    try {
      const response = await api.post<SubmitReviewResponse>(
        "/api/reviews",
        reviewData
      );

      return response.data;
    } catch (error) {
      return rejectWithValue(
        getErrorMessage(error, "Unable to submit your review.")
      );
    }
  }
);

// GET REVIEWS FOR A TOUR

export const getTourReviews = createAsyncThunk<
  GetTourReviewsResponse,
  { tourId: string; page?: number; limit?: number },
  { rejectValue: string }
>(
  "review/getTourReviews",
  async ({ tourId, page = 1, limit = 10 }, { rejectWithValue }) => {
    try {
      const response = await api.get<GetTourReviewsResponse>(
        `/api/reviews/tour/${tourId}`,
        {
          params: { page, limit },
        }
      );

      return response.data;
    } catch (error) {
      return rejectWithValue(
        getErrorMessage(error, "Unable to load tour reviews.")
      );
    }
  }
);

// SLICE

const reviewSlice = createSlice({
  name: "review",
  initialState,

  reducers: {
    clearReviews: (state) => {
      state.reviews = [];
      state.tourSummary = null;
      state.pagination = null;
      state.error = null;
      state.loading = false;
    },

    clearReviewMessages: (state) => {
      state.submitError = null;
      state.successMessage = null;
    },
  },

  extraReducers: (builder) => {
    builder

      // SUBMIT REVIEW
      .addCase(submitReview.pending, (state) => {
        state.submitting = true;
        state.submitError = null;
        state.successMessage = null;
      })
      .addCase(submitReview.fulfilled, (state, action) => {
        state.submitting = false;
        state.successMessage = action.payload.message;

        const newReview = action.payload.data.review;

        const alreadyExists = state.reviews.some(
          (review) => review._id === newReview._id
        );

        if (!alreadyExists) {
          state.reviews.unshift(newReview);
        }

        if (state.tourSummary) {
          state.tourSummary.averageRating =
            action.payload.data.averageRating;

          state.tourSummary.reviewCount =
            action.payload.data.reviewCount;
        }
      })
      .addCase(submitReview.rejected, (state, action) => {
        state.submitting = false;
        state.submitError =
          action.payload || "Unable to submit your review.";
      })

      // GET TOUR REVIEWS
      .addCase(getTourReviews.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(getTourReviews.fulfilled, (state, action) => {
        state.loading = false;
        state.reviews = action.payload.data.reviews;
        state.tourSummary = action.payload.data.tour;
        state.pagination = action.payload.data.pagination;
      })
      .addCase(getTourReviews.rejected, (state, action) => {
        state.loading = false;
        state.error =
          action.payload || "Unable to load tour reviews.";
      });
  },
});

// EXPORT ACTIONS

export const {
  clearReviews,
  clearReviewMessages,
} = reviewSlice.actions;

export default reviewSlice.reducer;
