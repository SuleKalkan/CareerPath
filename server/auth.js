import { createAuth0Api, requiresAuth } from "@auth0/auth0-express-api";

export function createAuth0Authentication({
  issuerBaseUrl = process.env.AUTH0_ISSUER_BASE_URL,
  audience = process.env.AUTH0_AUDIENCE,
  nodeEnv = process.env.NODE_ENV,
  customFetch,
} = {}) {
  if (!issuerBaseUrl && !audience) {
    if (nodeEnv === "production") {
      throw new Error("AUTH0_ISSUER_BASE_URL and AUTH0_AUDIENCE are required in production.");
    }

    return {
      apiRouter: null,
      authenticate(_request, response) {
        response.status(503).json({ error: "Authentication is not configured." });
      },
    };
  }

  if (!issuerBaseUrl || !audience) {
    throw new Error("AUTH0_ISSUER_BASE_URL and AUTH0_AUDIENCE must both be configured.");
  }

  let issuer;
  try {
    issuer = new URL(issuerBaseUrl.trim());
  } catch {
    throw new Error("AUTH0_ISSUER_BASE_URL must be a valid HTTPS issuer URL.");
  }
  if (
    issuer.protocol !== "https:"
    || issuer.username
    || issuer.password
    || (issuer.pathname !== "" && issuer.pathname !== "/")
    || issuer.search
    || issuer.hash
  ) {
    throw new Error("AUTH0_ISSUER_BASE_URL must be a valid HTTPS issuer URL.");
  }

  const apiRouter = createAuth0Api({
    domain: issuer.toString(),
    audience: audience.trim(),
    ...(customFetch ? { customFetch } : {}),
  });
  const verifyAccessToken = requiresAuth();

  return {
    apiRouter,
    authenticate(request, response, next) {
      verifyAccessToken(request, response, (error) => {
        if (error) return next(error);

        const subject = request.auth0?.user?.sub;
        if (typeof subject !== "string" || !subject.trim()) {
          return response
            .status(401)
            .set("WWW-Authenticate", 'Bearer error="invalid_token"')
            .json({ error: "Invalid token." });
        }

        request.authContext = Object.freeze({ sub: subject });
        return next();
      });
    },
  };
}
