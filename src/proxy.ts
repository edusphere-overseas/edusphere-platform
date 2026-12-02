import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { portalConfigured, supabaseKey, supabaseUrl } from "@/lib/supabase/env";

/**
 * Keeps portal sign-ins fresh (Supabase sessions are short-lived and renewed here,
 * where cookies can be written) and sends signed-out visitors to the sign-in page.
 * Every page and action still checks access itself; this is not the only guard.
 */
export async function proxy(request: NextRequest) {
  if (!portalConfigured) return NextResponse.next({ request });

  let response = NextResponse.next({ request });
  const supabase = createServerClient(supabaseUrl, supabaseKey, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll(cookiesToSet, headers) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
        Object.entries(headers ?? {}).forEach(([key, value]) => response.headers.set(key, value));
      },
    },
  });

  const { data } = await supabase.auth.getClaims();
  const signedIn = Boolean(data?.claims?.sub);
  const twoStepDone = data?.claims?.aal === "aal2";
  const { pathname, search } = request.nextUrl;

  const isPrivate = ["/portal", "/edusphereuser", "/eduspherepanel"].some((p) => pathname === p || pathname.startsWith(p + "/")) || pathname === "/welcome";
  if (!signedIn && isPrivate) {
    const url = request.nextUrl.clone();
    url.pathname = "/sign-in";
    url.search = "";
    url.searchParams.set("next", pathname + search);
    return redirectWith(response, url);
  }
  // The staff area and content panel need the second sign-in step (authenticator app) first.
  // The pages, their actions and the database rules check it again.
  const isStaffArea = ["/edusphereuser", "/eduspherepanel"].some((p) => pathname === p || pathname.startsWith(p + "/"));
  if (signedIn && isStaffArea && !twoStepDone) {
    const url = request.nextUrl.clone();
    url.pathname = "/two-step";
    url.search = "";
    url.searchParams.set("next", pathname + search);
    return redirectWith(response, url);
  }
  if (signedIn && (pathname === "/sign-in" || pathname === "/sign-up")) {
    const url = request.nextUrl.clone();
    url.pathname = "/portal";
    url.search = "";
    return redirectWith(response, url);
  }
  return response;
}

/** Redirect while keeping any refreshed session cookies. */
function redirectWith(response: NextResponse, url: URL) {
  const redirect = NextResponse.redirect(url);
  response.cookies.getAll().forEach((c) => redirect.cookies.set(c));
  redirect.headers.set("Cache-Control", "private, no-store");
  return redirect;
}

export const config = {
  matcher: ["/portal/:path*", "/edusphereuser/:path*", "/eduspherepanel/:path*", "/welcome", "/sign-in", "/sign-up", "/reset-password", "/two-step", "/auth/:path*"],
};
