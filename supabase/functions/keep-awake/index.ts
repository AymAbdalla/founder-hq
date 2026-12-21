import { keepAwake } from "./handler.ts";

Deno.serve((request) => keepAwake(request, { secret: Deno.env.get("HQ_WAKE_SECRET"), site: Deno.env.get("HQ_SITE_URL") }));
