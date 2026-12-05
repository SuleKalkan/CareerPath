import { createSign, generateKeyPairSync } from "node:crypto";
import express from "express";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { createAuth0Authentication } from "./auth.js";

const issuer = "https://careerpath-auth.test/";
const audience = "https://api.careerpath.local";
const subject = "auth0|verified-user";
const keyId = "careerpath-test-key";
const { privateKey, publicKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
const publicJwk = {
  ...publicKey.export({ format: "jwk" }),
  kid: keyId,
  alg: "RS256",
  use: "sig",
};

function createToken(claimOverrides = {}, algorithm = "RS256") {
  const now = Math.floor(Date.now() / 1000);
  const header = Buffer.from(JSON.stringify({ alg: algorithm, typ: "JWT", kid: keyId })).toString("base64url");
  const payload = Buffer.from(JSON.stringify({
    iss: issuer,
    sub: subject,
    aud: audience,
    iat: now,
    exp: now + 300,
    ...claimOverrides,
  })).toString("base64url");
  const signingInput = `${header}.${payload}`;
  const hash = { RS256: "RSA-SHA256", RS384: "RSA-SHA384", RS512: "RSA-SHA512" }[algorithm];
  const signature = createSign(hash).update(signingInput).sign(privateKey).toString("base64url");
  return `${signingInput}.${signature}`;
}

const mockFetch = vi.fn(async (input) => {
  const url = new URL(input instanceof Request ? input.url : String(input));
  if (url.pathname === "/.well-known/openid-configuration") {
    return new Response(JSON.stringify({
      issuer,
      jwks_uri: `${issuer}.well-known/jwks.json`,
    }), { headers: { "Content-Type": "application/json" } });
  }
  if (url.pathname === "/.well-known/jwks.json") {
    return new Response(JSON.stringify({ keys: [publicJwk] }), {
      headers: { "Content-Type": "application/json" },
    });
  }
  return new Response("Not found", { status: 404 });
});

const authentication = createAuth0Authentication({
  issuerBaseUrl: issuer,
  audience,
  nodeEnv: "test",
  customFetch: mockFetch,
});
const app = express();
let protectedHandlerCalls = 0;
app.use("/api", authentication.apiRouter);
app.get("/api/health", (_request, response) => response.json({ status: "ok" }));
app.get("/api/protected", authentication.authenticate, (request, response) => {
  protectedHandlerCalls += 1;
  response.json({ subject: request.authContext.sub });
});
app.post("/api/course-imports", authentication.authenticate, (_request, response) => {
  protectedHandlerCalls += 1;
  response.sendStatus(204);
});

let server;
let baseUrl;

beforeAll(async () => {
  server = app.listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

afterAll(async () => {
  await new Promise((resolve, reject) => {
    server.close((error) => error ? reject(error) : resolve());
  });
});

async function request(path, token, method = "GET") {
  return fetch(`${baseUrl}${path}`, {
    method,
    headers: token ? { Authorization: `Bearer ${token}` } : undefined,
  });
}

describe("Auth0 API authentication", () => {
  it("rejects requests without an Authorization header", async () => {
    const response = await request("/api/protected");
    expect(response.status).toBe(401);
  });

  it("rejects malformed bearer credentials", async () => {
    const response = await fetch(`${baseUrl}/api/protected`, {
      headers: { Authorization: "Bearer not-a-jwt" },
    });
    expect(response.status).toBe(401);
  });

  it("rejects invalid signatures", async () => {
    const token = createToken();
    const [header, payload, signature] = token.split(".");
    const invalidSignature = `${signature.startsWith("A") ? "B" : "A"}${signature.slice(1)}`;
    const response = await request("/api/protected", `${header}.${payload}.${invalidSignature}`);
    expect(response.status).toBe(401);
  });

  it("rejects unsupported signing algorithms", async () => {
    const response = await request("/api/protected", createToken({}, "RS512"));
    expect(response.status).toBe(401);
  });

  it("rejects expired tokens", async () => {
    const token = createToken({ exp: Math.floor(Date.now() / 1000) - 60 });
    const response = await request("/api/protected", token);
    expect(response.status).toBe(401);
  });

  it("rejects tokens from a different issuer", async () => {
    const token = createToken({ iss: "https://another-issuer.test/" });
    const response = await request("/api/protected", token);
    expect(response.status).toBe(401);
  });

  it("rejects tokens with a different audience", async () => {
    const token = createToken({ aud: "https://another-api.test" });
    const response = await request("/api/protected", token);
    expect(response.status).toBe(401);
  });

  it("makes the verified subject available to protected handlers", async () => {
    const response = await request("/api/protected", createToken());
    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({ subject });
  });

  it("keeps the health endpoint public", async () => {
    const response = await request("/api/health");
    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({ status: "ok" });
  });

  it("rejects unauthenticated uploads before the handler runs", async () => {
    const callsBefore = protectedHandlerCalls;
    const response = await request("/api/course-imports", undefined, "POST");
    expect(response.status).toBe(401);
    expect(protectedHandlerCalls).toBe(callsBefore);
  });
});

describe("missing Auth0 configuration", () => {
  it("does not allow development demo mode to bypass protected authentication", async () => {
    const demoAuthentication = createAuth0Authentication({
      issuerBaseUrl: "",
      audience: "",
      nodeEnv: "development",
      demoMode: true,
    });
    const demoApp = express();
    demoApp.get(
      "/api/protected",
      demoAuthentication.authenticate,
      (request, response) => response.json(request.authContext),
    );

    expect(demoAuthentication.apiRouter).toBeNull();
    const demoServer = demoApp.listen(0, "127.0.0.1");
    await new Promise((resolve) => demoServer.once("listening", resolve));
    try {
      const response = await fetch(`http://127.0.0.1:${demoServer.address().port}/api/protected`);
      expect(response.status).toBe(503);
    } finally {
      await new Promise((resolve, reject) => {
        demoServer.close((error) => error ? reject(error) : resolve());
      });
    }
  });

  it("fails securely in production when Auth0 configuration is absent", () => {
    expect(() => createAuth0Authentication({
      issuerBaseUrl: "",
      audience: "",
      nodeEnv: "production",
      demoMode: true,
    })).toThrow("AUTH0_ISSUER_BASE_URL and AUTH0_AUDIENCE are required in production.");
  });

  it("keeps development endpoints inaccessible when configuration is absent", async () => {
    const missingConfiguration = createAuth0Authentication({
      issuerBaseUrl: "",
      audience: "",
      nodeEnv: "development",
    });
    const unavailableApp = express();
    unavailableApp.get(
      "/api/protected",
      missingConfiguration.authenticate,
      (_request, response) => response.sendStatus(200),
    );
    const unavailableServer = unavailableApp.listen(0, "127.0.0.1");
    await new Promise((resolve) => unavailableServer.once("listening", resolve));
    try {
      const response = await fetch(
        `http://127.0.0.1:${unavailableServer.address().port}/api/protected`,
      );
      expect(response.status).toBe(503);
    } finally {
      await new Promise((resolve, reject) => {
        unavailableServer.close((error) => error ? reject(error) : resolve());
      });
    }
  });

  it("fails securely in production when configuration is absent", () => {
    expect(() => createAuth0Authentication({
      issuerBaseUrl: "",
      audience: "",
      nodeEnv: "production",
    })).toThrow("AUTH0_ISSUER_BASE_URL and AUTH0_AUDIENCE are required in production.");
  });
});
