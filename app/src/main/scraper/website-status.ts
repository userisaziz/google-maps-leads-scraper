/**
 * What happened when the app tried a business's website (CSV column
 * `website_fetch_status`). Pure: no I/O, so it is unit-tested directly.
 */
export type WebsiteFetchStatus =
  | "no_website" // the listing has no website
  | "not_checked" // enrichment was off, or the job predates this column
  | "success" // content was read (HTTP, or the browser after HTTP was not enough)
  | "js_shell" // page needs JavaScript and no browser pass ran (fast mode)
  | "blocked" // bot wall, or HTTP 403
  | "not_found" // HTTP 404
  | "http_error" // other HTTP 4xx/5xx
  | "unreachable" // DNS failure, refused connection or timeout
  | "invalid_url" // the listing's website is not a usable URL
  | "unsupported" // the response was not an HTML page
  | "browser_failed"; // the browser pass ran and threw

export const WEBSITE_FETCH_STATUSES: readonly WebsiteFetchStatus[] = [
  "no_website",
  "not_checked",
  "success",
  "js_shell",
  "blocked",
  "not_found",
  "http_error",
  "unreachable",
  "invalid_url",
  "unsupported",
  "browser_failed",
];

/** The fields of an HTTP enrichment result that decide the status. */
export interface HttpOutcome {
  reason?: string;
  httpStatus?: number;
}

/** Map the HTTP pass's outcome to a status. A browser pass can still override it (see engine). */
export function statusFromHttp(r: HttpOutcome): WebsiteFetchStatus {
  switch (r.reason) {
    case undefined:
      return "success";
    case "js-shell":
      return "js_shell";
    case "bot-wall":
      return "blocked";
    case "http-error":
      if (r.httpStatus === 403) return "blocked";
      if (r.httpStatus === 404) return "not_found";
      return "http_error";
    case "network":
      return "unreachable";
    case "bad-url":
      return "invalid_url";
    case "not-html":
      return "unsupported";
    default:
      return "success";
  }
}
