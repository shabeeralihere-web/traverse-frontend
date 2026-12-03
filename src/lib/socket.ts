
import { io, Socket } from "socket.io-client";

let socket: Socket | null = null;

export const getChatSocket = (): Socket => {
  if (!socket) {
    const serverUrl = process.env.NEXT_PUBLIC_API_URL;

    if (!serverUrl) {
      throw new Error("NEXT_PUBLIC_API_URL is not configured.");
    }

    socket = io(serverUrl, {
      withCredentials: true,
      autoConnect: false,
    });
  }

  return socket;
};

export const disconnectChatSocket = () => {
  if (socket) {
    socket.disconnect();
    socket = null;
  }
};
