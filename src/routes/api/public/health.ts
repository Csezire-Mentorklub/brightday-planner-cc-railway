import { createFileRoute } from "@tanstack/react-router";

// Railway's healthcheck: it accepts only a direct 200, and the app's pages may redirect.
// Answers without touching the database and without any data.
export const Route = createFileRoute("/api/public/health")({
  server: {
    handlers: {
      GET: () =>
        new Response("ok", {
          status: 200,
          headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" },
        }),
    },
  },
});
