function httpError(status, message) {
  const error = new Error(message);
  error.status = status;
  return error;
}

export async function getVerifiedAuth0Profile({
  subject,
  accessToken,
  issuerBaseUrl = process.env.AUTH0_ISSUER_BASE_URL,
  fetchImpl = fetch,
}) {
  if (typeof subject !== "string" || !subject.trim() || typeof accessToken !== "string" || !accessToken) {
    throw httpError(401, "A verified Auth0 access token is required.");
  }

  let userInfoUrl;
  try {
    const issuer = new URL(issuerBaseUrl);
    if (
      issuer.protocol !== "https:"
      || issuer.username
      || issuer.password
      || (issuer.pathname !== "" && issuer.pathname !== "/")
      || issuer.search
      || issuer.hash
    ) {
      throw new Error("Invalid issuer URL.");
    }
    userInfoUrl = new URL("userinfo", issuer);
  } catch {
    throw httpError(503, "Auth0 profile retrieval is not configured correctly.");
  }

  let response;
  try {
    response = await fetchImpl(userInfoUrl, {
      headers: { Authorization: `Bearer ${accessToken}` },
      signal: AbortSignal.timeout(5000),
    });
  } catch {
    throw httpError(503, "Auth0 profile retrieval is unavailable.");
  }
  if (!response.ok) {
    throw httpError(
      response.status === 401 || response.status === 403 ? 403 : 503,
      "Auth0 did not provide a profile for this access token.",
    );
  }

  let profile;
  try {
    profile = await response.json();
  } catch {
    throw httpError(502, "Auth0 returned an invalid profile response.");
  }
  if (!profile || typeof profile !== "object" || profile.sub !== subject) {
    throw httpError(401, "Auth0 profile subject does not match the authenticated subject.");
  }
  if (profile.email_verified !== true || typeof profile.email !== "string") {
    throw httpError(403, "A verified email address is required to create an account.");
  }

  const email = profile.email.trim().toLocaleLowerCase("en-US");
  if (!email || email.length > 320 || !email.includes("@")) {
    throw httpError(403, "Auth0 did not provide a valid verified email address.");
  }

  const name = typeof profile.name === "string" ? profile.name.trim() : "";
  const nickname = typeof profile.nickname === "string" ? profile.nickname.trim() : "";
  const displayName = (name || nickname || email.split("@")[0] || "CareerPath user").slice(0, 160);
  return { email, displayName };
}

export async function resolveOrProvisionUser(
  prisma,
  { subject, accessToken },
  { issuerBaseUrl = process.env.AUTH0_ISSUER_BASE_URL, fetchImpl = fetch } = {},
) {
  if (typeof subject !== "string" || !subject.trim()) {
    throw httpError(401, "A verified Auth0 subject is required.");
  }

  const existingUser = await prisma.user.findUnique({
    where: { auth0Subject: subject },
    select: { id: true },
  });
  if (existingUser) return existingUser;

  const profile = await getVerifiedAuth0Profile({
    subject,
    accessToken,
    issuerBaseUrl,
    fetchImpl,
  });

  const emailConflict = await prisma.user.findFirst({
    where: { email: { equals: profile.email, mode: "insensitive" } },
    select: { id: true },
  });
  if (emailConflict) {
    throw httpError(409, "An account with this verified email already exists. Contact support to resolve it.");
  }

  try {
    return await prisma.user.create({
      data: {
        auth0Subject: subject,
        email: profile.email,
        displayName: profile.displayName,
      },
      select: { id: true },
    });
  } catch (error) {
    if (error?.code !== "P2002") throw error;

    const concurrentlyCreatedUser = await prisma.user.findUnique({
      where: { auth0Subject: subject },
      select: { id: true },
    });
    if (concurrentlyCreatedUser) return concurrentlyCreatedUser;

    throw httpError(409, "An account with this verified email already exists. Contact support to resolve it.");
  }
}
