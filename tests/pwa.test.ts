import { existsSync, readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { beforeEach, describe, expect, it } from "vitest";
import manifest from "../src/app/manifest";

/** Runs the real public/sw.js in a sandbox with a small stand-in for the Cache API and a fetch we control. */
type Listener = (event: unknown) => void;
const ORIGIN = "https://ccp.test";

class FakeCache {
  entries = new Map<string, Response>();
  async match(req: { url: string } | string) { return this.entries.get(typeof req === "string" ? req : req.url)?.clone(); }
  async put(req: { url: string } | string, res: Response) { this.entries.set(typeof req === "string" ? req : req.url, res); }
}

function setup() {
  const listeners: Record<string, Listener> = {};
  const stores = new Map<string, FakeCache>();
  const net = { online: true, calls: [] as string[] };
  const caches = {
    open: async (n: string) => stores.get(n) ?? stores.set(n, new FakeCache()).get(n)!,
    keys: async () => [...stores.keys()],
    delete: async (n: string) => stores.delete(n),
  };
  const sandbox = {
    self: { addEventListener: (t: string, f: Listener) => (listeners[t] = f), location: { origin: ORIGIN }, skipWaiting: () => {}, clients: { claim: async () => {} } },
    caches,
    fetch: async (req: { url: string }) => {
      net.calls.push(req.url);
      if (!net.online) throw new TypeError("Failed to fetch");
      return new Response(`live ${req.url}`);
    },
    Request, Response, URL, Promise,
  };
  runInNewContext(readFileSync("public/sw.js", "utf8"), sandbox);
  return { listeners, stores, net };
}

type Req = { method: string; url: string; mode: string };
const nav = (path: string): Req => ({ method: "GET", url: ORIGIN + path, mode: "navigate" });

/** Sends a fetch event; returns the response the worker gave, or null when it left the request alone. */
async function fire(listeners: Record<string, Listener>, request: Req): Promise<Response | null> {
  let answer: Promise<Response> | null = null;
  listeners.fetch({ request, respondWith: (p: Promise<Response>) => (answer = p) });
  return answer ? await answer : null;
}

describe("service worker", () => {
  let w: ReturnType<typeof setup>;
  beforeEach(() => { w = setup(); });

  it("passes page loads through while online and never saves them", async () => {
    const res = await fire(w.listeners, nav("/dashboard"));
    expect(await res!.text()).toBe("live https://ccp.test/dashboard");
    expect([...w.stores.keys()].filter((k) => k.includes("page"))).toEqual([]);
    expect([...w.stores.values()].every((c) => c.entries.size === 0)).toBe(true);
  });

  it("shows the offline page, not a saved copy, when the network fails", async () => {
    await fire(w.listeners, nav("/attempts/abc"));
    w.net.online = false;
    const res = (await fire(w.listeners, nav("/attempts/abc")))!;
    expect(res.status).toBe(503);
    expect(res.headers.get("Cache-Control")).toBe("no-store");
    const html = await res.text();
    expect(html).toContain("You are offline");
    expect(html).not.toContain("live ");
  });

  it("keeps built assets: the second request does not need the network", async () => {
    const asset = { method: "GET", url: `${ORIGIN}/_next/static/chunks/app.js`, mode: "no-cors" };
    await fire(w.listeners, asset);
    w.net.online = false;
    expect(await (await fire(w.listeners, asset))!.text()).toBe(`live ${asset.url}`);
  });

  it("leaves everything else to the browser", async () => {
    const left: Req[] = [
      { method: "POST", url: `${ORIGIN}/auth/signout`, mode: "navigate" },
      { method: "GET", url: "https://abc.supabase.co/rest/v1/rpc/save_answer", mode: "cors" },
      { method: "GET", url: `${ORIGIN}/dashboard?_rsc=1x2y`, mode: "navigate" },
      { method: "GET", url: `${ORIGIN}/dashboard?_rsc=1x2y`, mode: "cors" },
      { method: "GET", url: `${ORIGIN}/_next/image?url=%2Flogo.png&w=96&q=70`, mode: "no-cors" },
      { method: "GET", url: `${ORIGIN}/api/anything`, mode: "cors" },
    ];
    for (const r of left) expect(await fire(w.listeners, r), `${r.method} ${r.url}`).toBeNull();
  });

  it("drops caches of older versions when it starts", async () => {
    w.stores.set("ccp-static-v0", new FakeCache());
    w.stores.set("other-app", new FakeCache());
    let done: Promise<unknown> = Promise.resolve();
    w.listeners.activate({ waitUntil: (p: Promise<unknown>) => (done = p) });
    await done;
    expect([...w.stores.keys()]).not.toContain("ccp-static-v0");
    expect([...w.stores.keys()]).toContain("other-app");
  });
});

describe("web app manifest", () => {
  const m = manifest();

  it("opens the app on the dashboard and is installable", () => {
    expect(m.start_url).toBe("/dashboard");
    expect(m.display).toBe("standalone");
    expect(m.name).toBeTruthy();
    expect(m.short_name!.length).toBeLessThanOrEqual(12);
  });

  it("points at icons that exist, including a maskable one", () => {
    for (const icon of m.icons!) expect(existsSync(`public${icon.src}`), icon.src).toBe(true);
    expect(m.icons!.some((i) => i.sizes === "192x192")).toBe(true);
    expect(m.icons!.some((i) => i.sizes === "512x512" && i.purpose === "maskable")).toBe(true);
    expect(existsSync("public/apple-touch-icon.png")).toBe(true);
  });
});

describe("sign-in proxy", () => {
  // The browser fetches the manifest and the worker without the session cookie: if the proxy saw them it would redirect them to the sign-in page.
  const matcher = /matcher: \["(.+)"\]/.exec(readFileSync("src/proxy.ts", "utf8"))![1].replace(/\\\\/g, "\\");
  const re = new RegExp(`^${matcher}$`);
  it("lets the manifest, worker and icons through untouched", () => {
    for (const p of ["/manifest.webmanifest", "/sw.js", "/icon-192.png", "/apple-touch-icon.png", "/_next/static/a.js"]) expect(re.test(p), p).toBe(false);
  });
  it("still covers the app's pages", () => {
    for (const p of ["/dashboard", "/attempts/abc", "/exams/AWS-SAA", "/auth/callback", "/"]) expect(re.test(p), p).toBe(true);
  });
});
