import { getObject, isMediaKey, storageConfigured } from "@/lib/cms/media";

/**
 * Website photos and job descriptions uploaded in the content panel: /media/<id>/<name>.
 * Only files under media/ are served (student documents and CVs never are). Each upload gets
 * a new address, so the files can be cached for a year.
 */
export async function GET(_: Request, { params }: RouteContext<"/media/[...path]">) {
  const key = "media/" + (await params).path.join("/");
  if (!isMediaKey(key) || !storageConfigured()) return new Response("Not found", { status: 404 });
  try {
    const obj = await getObject(key);
    const body = obj.Body?.transformToWebStream();
    if (!body) return new Response("Not found", { status: 404 });
    const name = key.split("/").pop()!;
    const type = obj.ContentType || "application/octet-stream";
    return new Response(body, {
      headers: {
        "Content-Type": type,
        ...(obj.ContentLength ? { "Content-Length": String(obj.ContentLength) } : {}),
        "Cache-Control": "public, max-age=31536000, s-maxage=31536000, immutable",
        "Content-Disposition": `${type.startsWith("image/") ? "inline" : "attachment"}; filename="${name}"`,
        "X-Content-Type-Options": "nosniff",
        // A file opened on its own can't run scripts, even if it were made to look like a web page
        "Content-Security-Policy": "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; sandbox",
      },
    });
  } catch (error) {
    const name = (error as { name?: string })?.name;
    if (name === "NoSuchKey" || name === "NotFound") return new Response("Not found", { status: 404 });
    console.error("[media] failed:", error instanceof Error ? error.message : error);
    return new Response("Unavailable", { status: 503 });
  }
}
