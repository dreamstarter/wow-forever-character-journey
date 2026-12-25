import type { NextResponse } from "next/server";

export const BNET_OAUTH_COOKIES = {
  state: "bnet_oauth_state",
  region: "bnet_oauth_region",
  mode: "bnet_oauth_mode",
  next: "bnet_oauth_next",
} as const;

export function setBnetOAuthCookies(
  response: NextResponse,
  values: {
    state: string;
    region: string;
    mode: "connect" | "login";
    nextPath?: string;
  },
): void {
  const options = {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 600,
  };

  response.cookies.set(BNET_OAUTH_COOKIES.state, values.state, options);
  response.cookies.set(BNET_OAUTH_COOKIES.region, values.region, options);
  response.cookies.set(BNET_OAUTH_COOKIES.mode, values.mode, options);

  if (values.nextPath !== undefined) {
    response.cookies.set(BNET_OAUTH_COOKIES.next, values.nextPath, options);
  } else {
    response.cookies.delete(BNET_OAUTH_COOKIES.next);
  }
}

export function clearBnetOAuthCookies(response: NextResponse): void {
  response.cookies.delete(BNET_OAUTH_COOKIES.state);
  response.cookies.delete(BNET_OAUTH_COOKIES.region);
  response.cookies.delete(BNET_OAUTH_COOKIES.mode);
  response.cookies.delete(BNET_OAUTH_COOKIES.next);
}
