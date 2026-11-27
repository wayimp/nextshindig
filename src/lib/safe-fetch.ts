import dns from "node:dns";
import http from "node:http";
import https from "node:https";
import net from "node:net";

/**
 * Fetch a user-supplied URL without letting it reach our own network (SSRF). The address check happens inside the
 * socket's DNS lookup, so it applies to the exact IP we connect to (no resolve-then-connect gap), and again on
 * every redirect. Also caps the size and time of the download.
 */

const MAX_BYTES = 2_000_000;
const TIMEOUT_MS = 8000;
const MAX_REDIRECTS = 3;

export class FetchError extends Error {}

/** True for loopback, private, link-local, CGNAT, multicast, and other non-public addresses. */
export function isPrivateAddress(ip: string): boolean {
  if (net.isIPv4(ip)) {
    const [a, b] = ip.split(".").map(Number);
    return (
      a === 0 || a === 10 || a === 127 ||
      (a === 100 && b >= 64 && b <= 127) ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) ||
      (a === 192 && b === 0) ||
      (a === 198 && (b === 18 || b === 19)) ||
      a >= 224
    );
  }
  if (net.isIPv6(ip)) {
    const v = ip.toLowerCase();
    if (v === "::" || v === "::1") return true;
    const mapped = v.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/); // IPv4-mapped
    if (mapped) return isPrivateAddress(mapped[1]);
    return /^f[cd]/.test(v) || /^fe[89ab]/.test(v) || v.startsWith("ff");
  }
  return true; // not an IP we understand: refuse
}

const guardedLookup: net.LookupFunction = (hostname, options, callback) => {
  dns.lookup(hostname, { ...options, all: true }, (err, addresses) => {
    if (err) return (callback as (e: Error) => void)(err);
    const list = addresses as dns.LookupAddress[];
    if (list.length === 0 || list.some((a) => isPrivateAddress(a.address))) {
      return (callback as (e: Error) => void)(new FetchError("That address points to a private network"));
    }
    if ((options as { all?: boolean }).all) return (callback as (e: null, a: dns.LookupAddress[]) => void)(null, list);
    return (callback as (e: null, a: string, f: number) => void)(null, list[0].address, list[0].family);
  });
};

/** Accepts http(s) and webcal(s) links; returns a normalized https/http URL or null. */
export function normalizeFeedUrl(input: string): URL | null {
  let s = input.trim();
  s = s.replace(/^webcals:\/\//i, "https://").replace(/^webcal:\/\//i, "https://");
  try {
    const u = new URL(s);
    if ((u.protocol !== "https:" && u.protocol !== "http:") || u.username || u.password) return null;
    return u;
  } catch {
    return null;
  }
}

function get(url: URL): Promise<{ status: number; location?: string; body: string }> {
  return new Promise((resolve, reject) => {
    // A literal IP in the URL skips DNS, so check it directly
    if (net.isIP(url.hostname.replace(/^\[|\]$/g, "")) && isPrivateAddress(url.hostname.replace(/^\[|\]$/g, ""))) {
      return reject(new FetchError("That address points to a private network"));
    }
    const lib = url.protocol === "https:" ? https : http;
    const req = lib.get(
      url,
      { lookup: guardedLookup, timeout: TIMEOUT_MS, headers: { "User-Agent": "NextShindigEventFinder/0.1", Accept: "text/calendar, text/plain, */*" } },
      (res) => {
        const status = res.statusCode ?? 0;
        if (status >= 300 && status < 400 && res.headers.location) {
          res.resume();
          return resolve({ status, location: res.headers.location, body: "" });
        }
        const chunks: Buffer[] = [];
        let size = 0;
        res.on("data", (c: Buffer) => {
          size += c.length;
          if (size > MAX_BYTES) {
            req.destroy(new FetchError("That calendar file is too large (limit 2 MB)"));
            return;
          }
          chunks.push(c);
        });
        res.on("end", () => resolve({ status, body: Buffer.concat(chunks).toString("utf8") }));
        res.on("error", reject);
      },
    );
    req.on("timeout", () => req.destroy(new FetchError("The calendar link took too long to respond")));
    req.on("error", reject);
  });
}

/** Download text from a public URL. Throws FetchError with a message safe to show the user. */
export async function fetchPublicText(input: string): Promise<string> {
  let url = normalizeFeedUrl(input);
  if (!url) throw new FetchError("Enter a full web address starting with https://");
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    let res;
    try {
      res = await get(url);
    } catch (e) {
      if (e instanceof FetchError) throw e;
      throw new FetchError("Couldn't download that calendar link");
    }
    if (res.location) {
      const next = normalizeFeedUrl(new URL(res.location, url).toString());
      if (!next) throw new FetchError("The calendar link redirected somewhere unsupported");
      url = next;
      continue;
    }
    if (res.status < 200 || res.status >= 300) throw new FetchError(`The calendar link responded with an error (${res.status})`);
    return res.body;
  }
  throw new FetchError("The calendar link redirected too many times");
}
