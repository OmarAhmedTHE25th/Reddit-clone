/// <reference types="vite/client" />

interface ImportMetaEnv {
  // Optional API origin for Socket.IO, e.g. https://api.example.com.
  // Defaults to the page's own origin, where `/api` is proxied to the server.
  readonly VITE_SOCKET_URL?: string;
}
