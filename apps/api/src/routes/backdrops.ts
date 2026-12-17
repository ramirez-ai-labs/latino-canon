import { Hono } from "hono";
import type { Env } from "../bindings.js";

export const backdropsRoute = new Hono<{ Bindings: Env }>();

/**
 * Serves cached backdrop images from R2, the same way /posters does: titles.backdrop_key
 * stores the full key ("backdrops/<file>"), the web app's backdropUrl() strips the prefix,
 * and this route re-adds it rather than trusting a client-supplied path.
 */
backdropsRoute.get("/:file", async (c) => {
  const object = await c.env.POSTERS.get(`backdrops/${c.req.param("file")}`);
  if (!object) return c.notFound();

  const headers = new Headers();
  object.writeHttpMetadata(headers);
  headers.set("etag", object.httpEtag);
  headers.set("cache-control", "public, max-age=86400");
  return new Response(object.body, { headers });
});
