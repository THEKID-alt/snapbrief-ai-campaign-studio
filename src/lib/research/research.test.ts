import { test } from "node:test";
import assert from "node:assert/strict";
import {
  researchCompetitors,
  MAX_URLS,
  MAX_PAGE_BYTES,
  FETCH_TIMEOUT_MS,
  type ResearchDeps,
  type ResearchFact,
  type ResearchResult,
  type ResolveHostname,
} from "./research.server";

const GATEWAY = "https://ai.gateway.lovable.dev/v1/chat/completions";
const ORIGINAL_FETCH = globalThis.fetch;
const PUBLIC_IPV4 = "93.184.216.34";
const PUBLIC_IPV6 = "2606:2800:220:1:248:1893:25c8:1946";

const defaultTestResolver: ResolveHostname = async (hostname) => {
  const host = hostname.toLowerCase().replace(/\.+$/, "");
  if (host === "example.com" || host.endsWith(".example.com")) return [PUBLIC_IPV4, PUBLIC_IPV6];
  throw new Error(`unexpected DNS lookup: ${hostname}`);
};

function runResearch(urls: string[], options: ResearchDeps = {}): Promise<ResearchResult> {
  return researchCompetitors(urls, {
    resolveHostname: options.resolveHostname ?? defaultTestResolver,
    timeoutMs: options.timeoutMs ?? FETCH_TIMEOUT_MS,
  });
}

function setupAiEnv(): void {
  delete process.env["GEMINI_API_KEY"];
  process.env["LOVABLE_API_KEY"] = "test-key";
}

function restoreEnv(): void {
  delete process.env["LOVABLE_API_KEY"];
}

async function withFetch<T>(
  handlers: (input: string) => Response | null,
  fn: () => Promise<T>,
): Promise<{ result: T; calls: string[] }> {
  setupAiEnv();
  const original = globalThis.fetch;
  const calls: string[] = [];
  const mock = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    calls.push(String(input));
    const response = handlers(String(input));
    if (!response) throw new Error(`fetch not mocked for: ${input}`);
    return response;
  };
  globalThis.fetch = mock as typeof fetch;
  try {
    const result = await fn();
    return { result, calls };
  } finally {
    globalThis.fetch = original;
    restoreEnv();
  }
}

function html(title: string, body: string): string {
  return `<html><head><title>${title}</title></head><body><article>${body}</article></body></html>`;
}

function gatewayResponse(facts: Array<{ fact: string; sourceUrl: string }>): Response {
  const payload = { choices: [{ message: { content: JSON.stringify(facts) } }] };
  return new Response(JSON.stringify(payload), {
    status: 200,
    headers: { "content-type": "application/json" },
  });
}

test("returns short researched facts with source URLs and drops unfetched facts", async () => {
  const { result, calls } = await withFetch(
    (input) => {
      if (input === "https://example.com/page-a") {
        return new Response(html("A", "Acme Corp launched a $10M widget in 2024."), {
          status: 200,
          headers: { "content-type": "text/html" },
        });
      }
      if (input === "https://example.com/page-b") {
        return new Response(html("B", "WidgetCo is headquartered in Berlin."), {
          status: 200,
          headers: { "content-type": "text/html" },
        });
      }
      if (input === GATEWAY) {
        return gatewayResponse([
          { fact: "Acme launched a $10M widget in 2024.", sourceUrl: "https://example.com/page-a" },
          { fact: "WidgetCo is headquartered in Berlin.", sourceUrl: "https://example.com/page-b" },
          { fact: "Secret fact", sourceUrl: "https://example.com/not-fetched" },
        ]);
      }
      return null;
    },
    () => runResearch(["https://example.com/page-a", "https://example.com/page-b"]),
  );

  assert.equal(result.facts.length, 2);
  for (const f of result.facts) {
    assert.equal(f.evidence, "researched");
    assert.ok(f.fact.length > 0 && f.fact.length <= 500);
    assert.ok(
      result.fetched.some((p) => p.url === f.sourceUrl),
      `fact source not fetched: ${f.sourceUrl}`,
    );
  }
  assert.ok(result.facts.some((f) => f.sourceUrl === "https://example.com/page-a"));
  assert.ok(result.facts.some((f) => f.sourceUrl === "https://example.com/page-b"));
  assert.ok(!result.facts.some((f) => f.sourceUrl === "https://example.com/not-fetched"));
  assert.ok(calls.includes("https://example.com/page-a"));
  assert.ok(calls.includes("https://example.com/page-b"));
  assert.ok(calls.includes(GATEWAY));
});

test("never labels facts as verified", async () => {
  const { result } = await withFetch(
    (input) => {
      if (input === "https://example.com/page-a") {
        return new Response(html("A", "Acme Corp launched a widget."), {
          status: 200,
          headers: { "content-type": "text/html" },
        });
      }
      if (input === GATEWAY) {
        return gatewayResponse([
          { fact: "Acme launched a widget.", sourceUrl: "https://example.com/page-a" },
        ]);
      }
      return null;
    },
    () => runResearch(["https://example.com/page-a"]),
  );

  for (const f of result.facts) {
    assert.notEqual(f.evidence, "verified");
    assert.equal(f.evidence, "researched");
  }
});

test("rejects non-http/https URLs without fetching them", async () => {
  const { result, calls } = await withFetch(
    () => {
      throw new Error("should not fetch");
    },
    () => runResearch(["ftp://example.com/x", "file:///etc/passwd", "mailto:test@example.com"]),
  );

  assert.equal(result.facts.length, 0);
  assert.equal(result.fetched.length, 0);
  assert.equal(result.errors.length, 3);
  assert.equal(calls.length, 0);
  for (const e of result.errors) {
    assert.equal(e.message, "Only http/https URLs are allowed.");
  }
});

test("blocks localhost and private/internal IP addresses", async () => {
  const blocked = [
    "http://127.0.0.1/",
    "http://localhost/",
    "http://10.0.0.1/",
    "http://192.168.1.1/",
    "http://172.16.0.1/",
    "http://169.254.169.254/",
    "http://[::1]/",
  ];
  for (const url of blocked) {
    const { result, calls } = await withFetch(
      () => {
        throw new Error("should not fetch");
      },
      () => runResearch([url]),
    );

    assert.equal(result.facts.length, 0);
    assert.equal(result.fetched.length, 0);
    assert.equal(result.errors.length, 1);
    assert.equal(calls.length, 0);
    assert.ok(result.errors[0]!.message.startsWith("Blocked host:"));
  }
});

test("blocks redirects to private addresses", async () => {
  const { result } = await withFetch(
    (input) => {
      if (input === "https://example.com/redirect") {
        return new Response(null, {
          status: 302,
          headers: { location: "http://127.0.0.1/internal" },
        });
      }
      return null;
    },
    () => runResearch(["https://example.com/redirect"]),
  );

  assert.equal(result.fetched.length, 0);
  assert.equal(result.errors.length, 1);
  assert.ok(result.errors[0]!.message.includes("127.0.0.1"));
});

test("blocks localhost with a trailing dot and *.localhost, *.local and *.internal names", async () => {
  const blocked = [
    "http://localhost./",
    "http://LOCALHOST./",
    "http://app.localhost/",
    "http://app.localhost./",
    "http://foo.local/",
    "http://foo.internal/",
  ];
  for (const url of blocked) {
    const { result, calls } = await withFetch(
      () => {
        throw new Error("should not fetch");
      },
      () => runResearch([url]),
    );

    assert.equal(result.facts.length, 0);
    assert.equal(result.fetched.length, 0);
    assert.equal(result.errors.length, 1);
    assert.equal(calls.length, 0);
    assert.ok(result.errors[0]!.message.startsWith("Blocked host:"));
  }
});

test("blocks IPv6 unique-local and link-local ranges by parsing the address", async () => {
  const blocked = [
    "http://[fd12:3456::1]/",
    "http://[fc00::1]/",
    "http://[fdff::1]/",
    "http://[fe80::1]/",
    "http://[febf::1]/",
  ];
  for (const url of blocked) {
    const { result, calls } = await withFetch(
      () => {
        throw new Error("should not fetch");
      },
      () => runResearch([url]),
    );

    assert.equal(result.facts.length, 0);
    assert.equal(result.fetched.length, 0);
    assert.equal(result.errors.length, 1);
    assert.equal(calls.length, 0);
    assert.ok(result.errors[0]!.message.startsWith("Blocked host:"));
  }
});

test("blocks hostnames whose DNS answers include private addresses, including nip.io", async () => {
  const resolveHostname: ResolveHostname = async (hostname) => {
    const host = hostname.toLowerCase().replace(/\.+$/, "");
    if (host === "127.0.0.1.nip.io") return ["127.0.0.1"];
    if (host === "mixed.example") return [PUBLIC_IPV4, "10.0.0.5"];
    if (host === "unresolved.test") {
      throw Object.assign(new Error("dns lookup failed"), { code: "ENOTFOUND" });
    }
    return [PUBLIC_IPV4, PUBLIC_IPV6];
  };

  for (const url of ["http://127.0.0.1.nip.io/", "http://mixed.example/"]) {
    const { result, calls } = await withFetch(
      () => {
        throw new Error("should not fetch");
      },
      () => runResearch([url], { resolveHostname }),
    );

    assert.equal(result.facts.length, 0);
    assert.equal(result.fetched.length, 0);
    assert.equal(result.errors.length, 1);
    assert.ok(result.errors[0]!.message.startsWith("Blocked host:"));
    assert.equal(calls.length, 0);
  }

  const unresolved = await withFetch(
    () => {
      throw new Error("should not fetch");
    },
    () => runResearch(["http://unresolved.test/"], { resolveHostname }),
  );
  assert.equal(unresolved.result.fetched.length, 0);
  assert.ok(unresolved.result.errors[0]!.message.includes("resolution failed"));
});

test("allows hostnames that resolve only to public A and AAAA addresses", async () => {
  const resolveHostname: ResolveHostname = async () => [PUBLIC_IPV4, PUBLIC_IPV6];
  const { result } = await withFetch(
    (input) => {
      if (input === "https://public.example/page") {
        return new Response(html("Public", "Public site content."), {
          status: 200,
          headers: { "content-type": "text/html" },
        });
      }
      if (input === GATEWAY) {
        return gatewayResponse([
          { fact: "Public site content is available.", sourceUrl: "https://public.example/page" },
        ]);
      }
      return null;
    },
    () => runResearch(["https://public.example/page"], { resolveHostname }),
  );

  assert.equal(result.errors.length, 0);
  assert.equal(result.fetched.length, 1);
  assert.equal(result.facts.length, 1);
});

test("resolves and blocks redirect targets before following them", async () => {
  const resolveHostname: ResolveHostname = async (hostname) => {
    const host = hostname.toLowerCase().replace(/\.+$/, "");
    if (host === "example.com") return [PUBLIC_IPV4, PUBLIC_IPV6];
    if (host === "127.0.0.1.nip.io") return ["127.0.0.1"];
    return [PUBLIC_IPV4, PUBLIC_IPV6];
  };

  const cases: Array<[string, string]> = [
    ["https://example.com/to-nip", "http://127.0.0.1.nip.io/secret"],
    ["https://example.com/to-localhost", "http://app.localhost./secret"],
  ];

  for (const [start, location] of cases) {
    const { result, calls } = await withFetch(
      (input) =>
        input === start ? new Response(null, { status: 302, headers: { location } }) : null,
      () => runResearch([start], { resolveHostname }),
    );

    assert.equal(result.fetched.length, 0);
    assert.equal(result.errors.length, 1);
    assert.ok(result.errors[0]!.message.startsWith("Blocked host:"));
    assert.equal(calls.length, 1);
    assert.ok(!calls.includes(location));
  }
});

test("keeps the timeout active while reading the response body", async () => {
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(new TextEncoder().encode(html("Slow", "Still loading...")));
    },
  });

  const { result, calls } = await withFetch(
    (input) => {
      if (input === "https://example.com/slow") {
        return new Response(stream, {
          status: 200,
          headers: { "content-type": "text/html" },
        });
      }
      if (input === GATEWAY) return gatewayResponse([]);
      return null;
    },
    async () => {
      let deadline: ReturnType<typeof setTimeout> | undefined;
      const stalled = new Promise<never>((_, reject) => {
        deadline = setTimeout(
          () => reject(new Error("stalled body was not stopped in time")),
          5000,
        );
      });
      try {
        return await Promise.race([
          runResearch(["https://example.com/slow"], { timeoutMs: 300 }),
          stalled,
        ]);
      } finally {
        if (deadline !== undefined) clearTimeout(deadline);
      }
    },
  );

  assert.equal(result.facts.length, 0);
  assert.equal(result.fetched.length, 0);
  assert.equal(result.errors.length, 1);
  assert.ok(/timed out/i.test(result.errors[0]!.message));
  assert.ok(!calls.includes(GATEWAY));
});

test("rejects more than 3 URLs", async () => {
  await assert.rejects(
    withFetch(
      () => {
        throw new Error("should not fetch");
      },
      () =>
        runResearch(["https://a.com/1", "https://a.com/2", "https://a.com/3", "https://a.com/4"]),
    ),
    /Maximum 3 URLs are allowed/,
  );
});

test("caps the page size read", async () => {
  const big = "x".repeat(3_000_000);
  const { result } = await withFetch(
    (input) => {
      if (input === GATEWAY) return gatewayResponse([]);
      return new Response(`<html><body>${big}</body></html>`, {
        status: 200,
        headers: { "content-type": "text/html" },
      });
    },
    () => runResearch(["https://example.com/big"]),
  );

  assert.equal(result.fetched.length, 1);
  assert.ok(
    result.fetched[0]!.bytes <= MAX_PAGE_BYTES,
    `bytes too high: ${result.fetched[0]!.bytes}`,
  );
});

test("returns empty facts when nothing is fetchable", async () => {
  const { result } = await withFetch(
    () => {
      throw new Error("should not fetch");
    },
    () => runResearch(["http://127.0.0.1/"]),
  );

  assert.equal(result.facts.length, 0);
  assert.equal(result.errors.length, 1);
});

test("returns empty facts when the AI returns nothing", async () => {
  const { result } = await withFetch(
    (input) => {
      if (input === "https://example.com/page-a") {
        return new Response(html("A", "Acme Corp launched a widget."), {
          status: 200,
          headers: { "content-type": "text/html" },
        });
      }
      if (input === GATEWAY) {
        return gatewayResponse([]);
      }
      return null;
    },
    () => runResearch(["https://example.com/page-a"]),
  );

  assert.equal(result.facts.length, 0);
  assert.equal(result.fetched.length, 1);
});
