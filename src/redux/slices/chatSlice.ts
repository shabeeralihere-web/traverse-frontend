
import { createAsyncThunk, createSlice, PayloadAction } from "@reduxjs/toolkit";
import type { AxiosError } from "axios";

import api from "@/lib/axios";

export interface ChatUser {
  _id: string;
  name: string;
  profilePhoto?: string;
  role?: "traveler" | "operator";
}

export interface ChatMessage {
  _id: string;
  conversation: string;
  sender: ChatUser | string;
  content: string;
  readAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ChatConversation {
  _id: string;
  booking: {
    _id: string;
    status: string;
  };
  traveler: ChatUser;
  operator: ChatUser;
  tour: {
    _id: string;
    title: string;
    photos?: string[];
    destination?: string;
  };
  lastMessage: ChatMessage | null;
  lastMessageAt: string | null;
  unreadCount: number;
  isReadOnly: boolean;
}

interface ChatState {
  conversations: ChatConversation[];
  messages: ChatMessage[];
  activeConversationId: string | null;
  conversationsLoading: boolean;
  messagesLoading: boolean;
  error: string | null;
}

interface ApiError {
  message: string;
}

interface ConversationsResponse {
  success: boolean;
  count: number;
  data: ChatConversation[];
}

interface MessagesResponse {
  success: boolean;
  count: number;
  isReadOnly: boolean;
  data: ChatMessage[];
}

const initialState: ChatState = {
  conversations: [],
  messages: [],
  activeConversationId: null,
  conversationsLoading: false,
  messagesLoading: false,
  error: null,
};

export const fetchConversations = createAsyncThunk<
  ChatConversation[],
  void,
  { rejectValue: string }
>("chat/fetchConversations", async (_, { rejectWithValue }) => {
  try {
    const response = await api.get<ConversationsResponse>("/api/chat");
    return response.data.data;
  } catch (error) {
    const axiosError = error as AxiosError<ApiError>;
    return rejectWithValue(
      axiosError.response?.data?.message || "Unable to load conversations."
    );
  }
});

export const fetchMessages = createAsyncThunk<
  ChatMessage[],
  string,
  { rejectValue: string }
>("chat/fetchMessages", async (conversationId, { rejectWithValue }) => {
  try {
    const response = await api.get<MessagesResponse>(
      `/api/chat/${conversationId}/messages`
    );
    return response.data.data;
  } catch (error) {
    const axiosError = error as AxiosError<ApiError>;
    return rejectWithValue(
      axiosError.response?.data?.message || "Unable to load messages."
    );
  }
});

export const markConversationRead = createAsyncThunk<
  void,
  string,
  { rejectValue: string }
>("chat/markRead", async (conversationId, { rejectWithValue }) => {
  try {
    await api.patch(`/api/chat/${conversationId}/read`);
  } catch (error) {
    const axiosError = error as AxiosError<ApiError>;
    return rejectWithValue(
      axiosError.response?.data?.message || "Unable to mark messages as read."
    );
  }
});

const chatSlice = createSlice({
  name: "chat",
  initialState,

  reducers: {
    setActiveConversation: (state, action: PayloadAction<string | null>) => {
      state.activeConversationId = action.payload;
      state.messages = [];
      state.error = null;
    },

    addMessage: (state, action: PayloadAction<ChatMessage>) => {
      const exists = state.messages.some(
        (message) => message._id === action.payload._id
      );

      if (!exists) {
        state.messages.push(action.payload);
      }

      const conversation = state.conversations.find(
        (item) => item._id === action.payload.conversation
      );

      if (conversation) {
        conversation.lastMessage = action.payload;
        conversation.lastMessageAt = action.payload.createdAt;
      }

      state.conversations.sort((a, b) => {
        const aTime = a.lastMessageAt
          ? new Date(a.lastMessageAt).getTime()
          : 0;
        const bTime = b.lastMessageAt
          ? new Date(b.lastMessageAt).getTime()
          : 0;
        return bTime - aTime;
      });
    },

    incrementUnreadCount: (
      state,
      action: PayloadAction<string>
    ) => {
      const conversation = state.conversations.find(
        (item) => item._id === action.payload
      );

      if (conversation) {
        conversation.unreadCount += 1;
      }
    },

    clearConversationUnread: (
      state,
      action: PayloadAction<string>
    ) => {
      const conversation = state.conversations.find(
        (item) => item._id === action.payload
      );

      if (conversation) {
        conversation.unreadCount = 0;
      }
    },

    updateMessagesRead: (
      state,
      action: PayloadAction<{
        conversationId: string;
        readerId: string;
        readAt: string;
      }>
    ) => {
      const { conversationId, readerId, readAt } = action.payload;

      state.messages = state.messages.map((message) => {
        const senderId =
          typeof message.sender === "string"
            ? message.sender
            : message.sender._id;

        if (
          message.conversation === conversationId &&
          senderId !== readerId &&
          !message.readAt
        ) {
          return { ...message, readAt };
        }

        return message;
      });
    },

    clearChatError: (state) => {
      state.error = null;
    },
  },

  extraReducers: (builder) => {
    builder
      .addCase(fetchConversations.pending, (state) => {
        state.conversationsLoading = true;
        state.error = null;
      })
      .addCase(fetchConversations.fulfilled, (state, action) => {
        state.conversationsLoading = false;
        state.conversations = action.payload;
      })
      .addCase(fetchConversations.rejected, (state, action) => {
        state.conversationsLoading = false;
        state.error = action.payload || "Unable to load conversations.";
      })

      .addCase(fetchMessages.pending, (state) => {
        state.messagesLoading = true;
        state.error = null;
      })
      .addCase(fetchMessages.fulfilled, (state, action) => {
        state.messagesLoading = false;
        state.messages = action.payload;
      })
      .addCase(fetchMessages.rejected, (state, action) => {
        state.messagesLoading = false;
        state.error = action.payload || "Unable to load messages.";
      })

      .addCase(markConversationRead.fulfilled, (state, action) => {
        const conversationId = action.meta.arg;
        const conversation = state.conversations.find(
          (item) => item._id === conversationId
        );

        if (conversation) {
          conversation.unreadCount = 0;
        }
      });
  },
});

export const {
  setActiveConversation,
  addMessage,
  incrementUnreadCount,
  clearConversationUnread,
  updateMessagesRead,
  clearChatError,
} = chatSlice.actions;

export default chatSlice.reducer;
