import { test } from "node:test";
import assert from "node:assert/strict";
import {
  researchCompetitors,
  MAX_URLS,
  MAX_PAGE_BYTES,
  type ResearchFact,
} from "./research.server";

const GATEWAY = "https://ai.gateway.lovable.dev/v1/chat/completions";
const ORIGINAL_FETCH = globalThis.fetch;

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
    () => researchCompetitors(["https://example.com/page-a", "https://example.com/page-b"]),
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
    () => researchCompetitors(["https://example.com/page-a"]),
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
    () =>
      researchCompetitors(["ftp://example.com/x", "file:///etc/passwd", "mailto:test@example.com"]),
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
      () => researchCompetitors([url]),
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
    () => researchCompetitors(["https://example.com/redirect"]),
  );

  assert.equal(result.fetched.length, 0);
  assert.equal(result.errors.length, 1);
  assert.ok(result.errors[0]!.message.includes("127.0.0.1"));
});

test("rejects more than 3 URLs", async () => {
  await assert.rejects(
    withFetch(
      () => {
        throw new Error("should not fetch");
      },
      () =>
        researchCompetitors([
          "https://a.com/1",
          "https://a.com/2",
          "https://a.com/3",
          "https://a.com/4",
        ]),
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
    () => researchCompetitors(["https://example.com/big"]),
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
    () => researchCompetitors(["http://127.0.0.1/"]),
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
    () => researchCompetitors(["https://example.com/page-a"]),
  );

  assert.equal(result.facts.length, 0);
  assert.equal(result.fetched.length, 1);
});
