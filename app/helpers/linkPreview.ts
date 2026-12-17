// Server-only: finds the preview image a website offers for shared links.
import { lookup as dnsLookup, type LookupAddress } from "node:dns";
import http from "node:http";
import https from "node:https";
import { BlockList, isIP, type LookupFunction } from "node:net";

const MAX_HTML = 512 * 1024;
const MAX_REDIRECTS = 3;

// The URL comes from a user, so only public internet addresses may be contacted.
// Otherwise this could be used to reach services on the server's own network.
const privateV4 = new BlockList();
for (const [network, prefix] of [
  ["0.0.0.0", 8], ["10.0.0.0", 8], ["100.64.0.0", 10], ["127.0.0.0", 8], ["169.254.0.0", 16], ["172.16.0.0", 12],
  ["192.0.0.0", 24], ["192.168.0.0", 16], ["198.18.0.0", 15], ["224.0.0.0", 4], ["240.0.0.0", 4],
] as const) privateV4.addSubnet(network, prefix, "ipv4");
const publicV6 = new BlockList();
publicV6.addSubnet("2000::", 3, "ipv6");
const tunnelV6 = new BlockList(); // These ranges can wrap a private IPv4 address
tunnelV6.addSubnet("2001::", 32, "ipv6");
tunnelV6.addSubnet("2002::", 16, "ipv6");

export function isPublicAddress(address: string): boolean {
  const family = isIP(address);
  if (family === 4) return !privateV4.check(address, "ipv4");
  return family === 6 && publicV6.check(address, "ipv6") && !tunnelV6.check(address, "ipv6");
}

// Checked as the connection is made, so a domain cannot pass the check and then
// point somewhere else.
export const publicLookup: LookupFunction = (hostname, options, callback) => {
  dnsLookup(hostname, { ...options, all: true }, (error, result) => {
    const addresses = result as LookupAddress[];
    if (error) return callback(error, "", 0);
    if (!addresses.length || !addresses.every(entry => isPublicAddress(entry.address))) {
      return callback(new Error("Address is not public"), "", 0);
    }
    if (options.all) return callback(null, addresses);
    callback(null, addresses[0].address, addresses[0].family);
  });
};

export function parsePublicUrl(value: string, base?: URL): URL | null {
  try {
    const text = value.trim();
    const url = base ? new URL(text, base) : new URL(/^[a-z][a-z\d+.-]*:/i.test(text) ? text : `https://${text}`);
    const host = url.hostname.replace(/^\[|\]$/g, "");
    const allowed = /^https?:$/.test(url.protocol) && !url.port && !url.username && !url.password && host.includes(".") && !isIP(host);
    return allowed ? url : null;
  } catch { return null; }
}

function readHead(url: URL, signal: AbortSignal, redirects = 0): Promise<{ html: string; url: URL }> {
  return new Promise((resolve, reject) => {
    const request = (url.protocol === "https:" ? https : http).get(url, {
      agent: false, lookup: publicLookup, signal,
      headers: { Accept: "text/html", "Accept-Encoding": "identity", "User-Agent": "Mozilla/5.0 (compatible; LinkPreview/1.0)" },
    }, response => {
      const status = response.statusCode || 0;
      if (status >= 300 && status < 400 && response.headers.location) {
        request.destroy();
        const next = parsePublicUrl(response.headers.location, url);
        if (!next || redirects >= MAX_REDIRECTS) return reject(new Error("Redirect not allowed"));
        return resolve(readHead(next, signal, redirects + 1));
      }
      if (status !== 200 || !/html/i.test(response.headers["content-type"] || "")) {
        request.destroy();
        return reject(new Error("No page to preview"));
      }
      let html = "";
      const finish = () => { resolve({ html, url }); request.destroy(); };
      response.setEncoding("utf8");
      response.on("data", (chunk: string) => {
        html += chunk;
        if (html.length >= MAX_HTML || /<\/head>/i.test(html)) finish();
      });
      response.on("end", finish);
      response.on("error", reject);
    });
    request.on("error", reject);
  });
}

export function previewImage(html: string, page: URL): string | null {
  const found = new Map<string, string>();
  for (const [tag] of html.matchAll(/<meta\b[^>]*>/gi)) {
    const attribute = (name: string) => {
      const match = tag.match(new RegExp(`\\s${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`, "i"));
      return match?.[1] ?? match?.[2];
    };
    const key = (attribute("property") || attribute("name"))?.toLowerCase();
    const content = attribute("content")?.trim();
    if (key && content && !found.has(key)) found.set(key, content);
  }
  for (const key of ["og:image:secure_url", "og:image", "og:image:url", "twitter:image", "twitter:image:src"]) {
    const content = found.get(key);
    const image = content && parsePublicUrl(content.replace(/&amp;|&#38;|&#x26;/gi, "&"), page);
    if (!image) continue;
    image.protocol = "https:"; // Browsers block http images on an https site
    if (image.href.length <= 2000) return image.href;
  }
  return null;
}

// Returns null whenever there is nothing usable; a preview is only ever a bonus
export async function findPreviewImage(link: string): Promise<{ image: string; page: string; site: string } | null> {
  const start = parsePublicUrl(link);
  if (!start) return null;
  try {
    const { html, url } = await readHead(start, AbortSignal.timeout(8_000));
    const image = previewImage(html, url);
    return image ? { image, page: url.href, site: url.hostname.replace(/^www\./, "") } : null;
  } catch { return null; }
}
