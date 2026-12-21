import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { authCookieOptions, supabasePublicKey, supabaseUrl } from "./config";

// Renews a sign-in that has run out and passes the new cookies on to the page and the browser.
// `requestHeaders` carries the CSP nonce set by the proxy.
//
// This runs near the visitor, far from the sign-in service, so it goes there only to renew.
// It does NOT check that the sign-in is genuine and must never decide who gets in: every
// signed-in page does that (requireSignedIn), and the database checks again on each request.
export async function refreshSession(request: NextRequest, requestHeaders: Headers): Promise<NextResponse> {
  let response = NextResponse.next({ request: { headers: requestHeaders } });

  const supabase = createServerClient(supabaseUrl(), supabasePublicKey(), {
    cookieOptions: authCookieOptions,
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (list) => {
        for (const { name, value } of list) request.cookies.set(name, value);
        requestHeaders.set("cookie", request.cookies.toString());
        response = NextResponse.next({ request: { headers: requestHeaders } });
        for (const { name, value, options } of list) response.cookies.set(name, value, options);
      },
    },
  });
  await supabase.auth.getSession();
  return response;
}
