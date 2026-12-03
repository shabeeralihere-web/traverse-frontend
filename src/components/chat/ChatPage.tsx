
"use client";

import { FormEvent, useEffect, useMemo, useRef, useState } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  MessageCircle,
  Send,
  UserRound,
} from "lucide-react";

import { getChatSocket } from "@/lib/socket";
import { useAppDispatch, useAppSelector } from "@/redux/hooks";
import {
  addMessage,
  clearConversationUnread,
  fetchConversations,
  fetchMessages,
  incrementUnreadCount,
  markConversationRead,
  setActiveConversation,
  updateMessagesRead,
  type ChatConversation,
  type ChatMessage,
} from "@/redux/slices/chatSlice";

function getSenderId(sender: ChatMessage["sender"]) {
  return typeof sender === "string" ? sender : sender._id;
}

function formatMessageTime(date: string) {
  return new Date(date).toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
  });
}

function formatConversationTime(date: string | null) {
  if (!date) return "";

  const messageDate = new Date(date);

  if (Number.isNaN(messageDate.getTime())) return "";

  const today = new Date();

  if (messageDate.toDateString() === today.toDateString()) {
    return formatMessageTime(date);
  }

  return messageDate.toLocaleDateString([], {
    day: "numeric",
    month: "short",
  });
}

export default function ChatPage() {
  const dispatch = useAppDispatch();
  const router = useRouter();

  const { user, initialized, isAuthenticated } = useAppSelector(
    (state) => state.auth
  );

  const {
    conversations,
    messages,
    activeConversationId,
    conversationsLoading,
    messagesLoading,
    error,
  } = useAppSelector((state) => state.chat);

  const [messageText, setMessageText] = useState("");
  const [sending, setSending] = useState(false);
  const [socketConnected, setSocketConnected] = useState(false);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const activeConversationRef = useRef<string | null>(null);

  const activeConversation = useMemo(
    () =>
      conversations.find(
        (conversation) => conversation._id === activeConversationId
      ) || null,
    [conversations, activeConversationId]
  );

  const otherParticipant = useMemo(() => {
    if (!activeConversation || !user) return null;

    return activeConversation.traveler._id === user._id
      ? activeConversation.operator
      : activeConversation.traveler;
  }, [activeConversation, user]);

  useEffect(() => {
    if (!initialized) return;

    if (!isAuthenticated || !user) {
      router.replace("/login");
      return;
    }

    if (user.role !== "traveler" && user.role !== "operator") {
      router.replace(
        user.role === "admin" ? "/admin" : "/"
      );
      return;
    }

    dispatch(fetchConversations());
  }, [initialized, isAuthenticated, user, router, dispatch]);

  useEffect(() => {
    if (!initialized || !isAuthenticated || !user) return;
    if (user.role !== "traveler" && user.role !== "operator") return;

    const socket = getChatSocket();

    const handleConnect = () => setSocketConnected(true);
    const handleDisconnect = () => setSocketConnected(false);

    const handleNewMessage = (payload: {
      conversationId: string;
      message: ChatMessage;
    }) => {
      dispatch(addMessage(payload.message));

      const senderId = getSenderId(payload.message.sender);
      const isIncoming = senderId !== user._id;
      const isCurrentlyOpen =
        activeConversationRef.current === payload.conversationId;

      if (isIncoming && !isCurrentlyOpen) {
        dispatch(incrementUnreadCount(payload.conversationId));
      }

      if (isIncoming && isCurrentlyOpen) {
        socket.emit("mark_read", {
          conversationId: payload.conversationId,
        });
        dispatch(clearConversationUnread(payload.conversationId));
        dispatch(markConversationRead(payload.conversationId));
      }
    };

    const handleMessagesRead = (payload: {
      conversationId: string;
      readerId: string;
      readAt: string;
    }) => {
      dispatch(updateMessagesRead(payload));
    };

    socket.on("connect", handleConnect);
    socket.on("disconnect", handleDisconnect);
    socket.on("new_message", handleNewMessage);
    socket.on("messages_read", handleMessagesRead);

    socket.connect();

    return () => {
      socket.off("connect", handleConnect);
      socket.off("disconnect", handleDisconnect);
      socket.off("new_message", handleNewMessage);
      socket.off("messages_read", handleMessagesRead);
      socket.disconnect();
      setSocketConnected(false);
    };
  }, [initialized, isAuthenticated, user, dispatch]);

  useEffect(() => {
    activeConversationRef.current = activeConversationId;

    if (!activeConversationId) return;

    const socket = getChatSocket();

    dispatch(fetchMessages(activeConversationId));

    socket.emit(
      "join_conversation",
      { conversationId: activeConversationId },
      (response: {
        success: boolean;
        message?: string;
      }) => {
        if (!response?.success) {
          console.error(
            response?.message || "Unable to join conversation."
          );
        }
      }
    );

    dispatch(clearConversationUnread(activeConversationId));
    dispatch(markConversationRead(activeConversationId));

    socket.emit("mark_read", {
      conversationId: activeConversationId,
    });
  }, [activeConversationId, dispatch]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const handleSelectConversation = (conversationId: string) => {
    if (conversationId === activeConversationId) return;

    setMessageText("");
    dispatch(setActiveConversation(conversationId));
  };

  const handleSendMessage = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    const content = messageText.trim();

    if (
      !content ||
      !activeConversation ||
      activeConversation.isReadOnly ||
      sending ||
      !socketConnected
    ) {
      return;
    }

    setSending(true);

    const socket = getChatSocket();

    socket.emit(
      "send_message",
      {
        conversationId: activeConversation._id,
        content,
      },
      (response: {
        success: boolean;
        data?: ChatMessage;
        message?: string;
      }) => {
        setSending(false);

        if (response?.success && response.data) {
          dispatch(addMessage(response.data));
          setMessageText("");
        } else {
          window.alert(response?.message || "Message could not be sent.");
        }
      }
    );
  };

  if (!initialized || !isAuthenticated || !user) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <p className="text-sm text-gray-500">Loading chat...</p>
      </div>
    );
  }

  if (user.role !== "traveler" && user.role !== "operator") {
    return null;
  }

  return (
    <div className="mx-auto flex h-[calc(100dvh-145px)] min-h-[500px] max-w-[1250px] flex-col overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm lg:h-[calc(100dvh-120px)]">
      <div className="flex items-center justify-between border-b border-gray-200 px-5 py-4">
        <div>
          <h1 className="text-lg font-semibold text-[#203b2a]">
            Messages
          </h1>
          <p className="mt-1 text-xs text-gray-500">
            Chat with your {user.role === "traveler" ? "tour operators" : "travelers"}
          </p>
        </div>

        <span className="flex items-center gap-2 text-xs text-gray-500">
          <span
            className={`h-2 w-2 rounded-full ${
              socketConnected ? "bg-green-500" : "bg-gray-400"
            }`}
          />
          {socketConnected ? "Connected" : "Connecting..."}
        </span>
      </div>

      <div className="flex min-h-0 flex-1">
        <aside
          className={`w-full shrink-0 flex-col border-r border-gray-200 md:flex md:w-[320px] lg:w-[350px] ${
            activeConversationId ? "hidden" : "flex"
          }`}
        >
          <div className="border-b border-gray-100 px-4 py-3">
            <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">
              Conversations
            </p>
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto">
            {conversationsLoading && conversations.length === 0 ? (
              <p className="p-5 text-sm text-gray-500">
                Loading conversations...
              </p>
            ) : conversations.length === 0 ? (
              <div className="flex h-full flex-col items-center justify-center px-6 text-center">
                <MessageCircle size={32} className="text-gray-300" />
                <p className="mt-3 text-sm font-medium text-gray-700">
                  No conversations yet
                </p>
                <p className="mt-1 text-xs text-gray-500">
                  Conversations will appear here when a booking has chat enabled.
                </p>
              </div>
            ) : (
              conversations.map((conversation: ChatConversation) => {
                const participant =
                  conversation.traveler._id === user._id
                    ? conversation.operator
                    : conversation.traveler;

                const selected =
                  conversation._id === activeConversationId;

                return (
                  <button
                    key={conversation._id}
                    type="button"
                    onClick={() =>
                      handleSelectConversation(conversation._id)
                    }
                    className={`flex w-full items-start gap-3 border-b border-gray-100 px-4 py-4 text-left transition hover:bg-gray-50 ${
                      selected ? "bg-green-50" : ""
                    }`}
                  >
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-full bg-gray-100">
                      {participant.profilePhoto ? (
                        <Image
                          src={participant.profilePhoto}
                          alt={participant.name}
                          width={44}
                          height={44}
                          unoptimized
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <UserRound size={20} className="text-gray-400" />
                      )}
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <p className="truncate text-sm font-semibold text-gray-800">
                          {participant.name}
                        </p>
                        <span className="shrink-0 text-[10px] text-gray-400">
                          {formatConversationTime(conversation.lastMessageAt)}
                        </span>
                      </div>

                      <p className="mt-1 truncate text-xs text-gray-500">
                        {conversation.tour.title}
                      </p>

                      <div className="mt-1 flex items-center justify-between gap-2">
                        <p className="truncate text-xs text-gray-400">
                          {conversation.lastMessage?.content ||
                            "No messages yet"}
                        </p>

                        {conversation.unreadCount > 0 && (
                          <span className="flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-[#245b3b] px-1.5 text-[10px] font-semibold text-white">
                            {conversation.unreadCount}
                          </span>
                        )}
                      </div>

                      {conversation.isReadOnly && (
                        <span className="mt-2 inline-block rounded bg-gray-100 px-2 py-1 text-[10px] text-gray-500">
                          Read only
                        </span>
                      )}
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </aside>

        <section
          className={`min-w-0 flex-1 flex-col ${
            activeConversationId ? "flex" : "hidden md:flex"
          }`}
        >
          {!activeConversation ? (
            <div className="hidden h-full flex-col items-center justify-center text-center md:flex">
              <MessageCircle size={42} className="text-gray-200" />
              <p className="mt-3 text-sm font-medium text-gray-600">
                Select a conversation
              </p>
              <p className="mt-1 text-xs text-gray-400">
                Your messages will appear here.
              </p>
            </div>
          ) : (
            <>
              <div className="flex items-center gap-3 border-b border-gray-200 px-4 py-3">
                <button
                  type="button"
                  onClick={() => dispatch(setActiveConversation(null))}
                  aria-label="Back to conversations"
                  className="rounded-lg p-2 text-gray-500 hover:bg-gray-100 md:hidden"
                >
                  <ArrowLeft size={19} />
                </button>

                <div className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full bg-gray-100">
                  {otherParticipant?.profilePhoto ? (
                    <Image
                      src={otherParticipant.profilePhoto}
                      alt={otherParticipant.name}
                      width={40}
                      height={40}
                      unoptimized
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <UserRound size={19} className="text-gray-400" />
                  )}
                </div>

                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-gray-800">
                    {otherParticipant?.name}
                  </p>
                  <p className="truncate text-xs text-gray-500">
                    {activeConversation.tour.title}
                  </p>
                </div>
              </div>

              <div className="min-h-0 flex-1 overflow-y-auto bg-[#f8faf9] px-4 py-5 sm:px-6">
                {messagesLoading ? (
                  <p className="text-center text-sm text-gray-500">
                    Loading messages...
                  </p>
                ) : messages.length === 0 ? (
                  <div className="flex h-full flex-col items-center justify-center text-center">
                    <MessageCircle size={34} className="text-gray-300" />
                    <p className="mt-3 text-sm text-gray-600">
                      Start the conversation
                    </p>
                    <p className="mt-1 text-xs text-gray-400">
                      Send a message about this booking.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {messages.map((message) => {
                      const isMine =
                        getSenderId(message.sender) === user._id;

                      return (
                        <div
                          key={message._id}
                          className={`flex ${
                            isMine ? "justify-end" : "justify-start"
                          }`}
                        >
                          <div
                            className={`max-w-[85%] rounded-2xl px-4 py-2.5 sm:max-w-[70%] ${
                              isMine
                                ? "rounded-br-md bg-[#245b3b] text-white"
                                : "rounded-bl-md border border-gray-200 bg-white text-gray-800"
                            }`}
                          >
                            <p className="whitespace-pre-wrap break-words text-sm">
                              {message.content}
                            </p>
                            <div
                              className={`mt-1 flex items-center justify-end gap-2 text-[10px] ${
                                isMine ? "text-green-100" : "text-gray-400"
                              }`}
                            >
                              <span>
                                {formatMessageTime(message.createdAt)}
                              </span>
                              {isMine && (
                                <span>
                                  {message.readAt ? "Read" : "Sent"}
                                </span>
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                    <div ref={messagesEndRef} />
                  </div>
                )}
              </div>

              {activeConversation.isReadOnly ? (
                <div className="border-t border-gray-200 bg-gray-50 px-4 py-4 text-center">
                  <p className="text-xs text-gray-500">
                    This conversation is read-only. New messages are disabled for this booking.
                  </p>
                </div>
              ) : (
                <form
                  onSubmit={handleSendMessage}
                  className="flex items-end gap-3 border-t border-gray-200 bg-white p-3 sm:p-4"
                >
                  <textarea
                    value={messageText}
                    onChange={(event) =>
                      setMessageText(event.target.value.slice(0, 2000))
                    }
                    placeholder="Type your message..."
                    rows={1}
                    maxLength={2000}
                    className="max-h-32 min-h-11 flex-1 resize-y rounded-lg border border-gray-200 px-3 py-3 text-sm text-gray-800 outline-none transition focus:border-[#245b3b] focus:ring-1 focus:ring-[#245b3b]"
                  />

                  <button
                    type="submit"
                    disabled={
                      !messageText.trim() ||
                      sending ||
                      !socketConnected
                    }
                    aria-label="Send message"
                    className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-[#245b3b] text-white transition hover:bg-[#203b2a] disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <Send size={18} />
                  </button>
                </form>
              )}
            </>
          )}
        </section>
      </div>

      {error && (
        <div className="border-t border-red-100 bg-red-50 px-4 py-2 text-xs text-red-700">
          {error}
        </div>
      )}
    </div>
  );
}
