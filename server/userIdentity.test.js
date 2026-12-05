import { describe, expect, it, vi } from "vitest"
import { resolveOrProvisionUser } from "./userIdentity.js"

const issuerBaseUrl = "https://careerpath-auth.test/"
const accessToken = "verified-access-token"

function createPrismaMock(existingUsers = []) {
  const users = existingUsers.map((user) => ({ ...user }))
  let nextId = 1
  const prisma = {
    user: {
      findUnique: vi.fn(async ({ where }) => {
        const user = users.find((item) => item.auth0Subject === where.auth0Subject)
        return user ? { id: user.id } : null
      }),
      findFirst: vi.fn(async ({ where }) => {
        const email = where.email.equals.toLocaleLowerCase("en-US")
        const user = users.find((item) => item.email.toLocaleLowerCase("en-US") === email)
        return user ? { id: user.id } : null
      }),
      create: vi.fn(async ({ data }) => {
        if (users.some((user) => user.auth0Subject === data.auth0Subject || user.email === data.email)) {
          const error = new Error("Unique constraint failed")
          error.code = "P2002"
          throw error
        }
        const user = { id: `user-${nextId++}`, ...data }
        users.push(user)
        return { id: user.id }
      }),
    },
  }
  return { prisma, users }
}

function profileResponse(overrides = {}) {
  return new Response(JSON.stringify({
    sub: "auth0|user-a",
    email: "user-a@example.test",
    email_verified: true,
    name: "User A",
    ...overrides,
  }), { headers: { "Content-Type": "application/json" } })
}

function profileFetch(responseFactory = profileResponse) {
  return vi.fn(async (url, options) => {
    expect(new URL(url).pathname).toBe("/userinfo")
    expect(options.headers.Authorization).toBe(`Bearer ${accessToken}`)
    return responseFactory()
  })
}

describe("Auth0 user provisioning", () => {
  it("resolves different subjects to separate user records", async () => {
    const { prisma, users } = createPrismaMock()
    const userA = await resolveOrProvisionUser(
      prisma,
      { subject: "auth0|user-a", accessToken },
      { issuerBaseUrl, fetchImpl: profileFetch() },
    )
    const userB = await resolveOrProvisionUser(
      prisma,
      { subject: "auth0|user-b", accessToken },
      {
        issuerBaseUrl,
        fetchImpl: profileFetch(() => profileResponse({
          sub: "auth0|user-b",
          email: "user-b@example.test",
          name: "User B",
        })),
      },
    )

    expect(userA.id).not.toBe(userB.id)
    expect(users.map(({ auth0Subject }) => auth0Subject)).toEqual(["auth0|user-a", "auth0|user-b"])
    expect(prisma.user.findUnique.mock.calls.every(([args]) => "auth0Subject" in args.where)).toBe(true)
  })

  it("reuses the existing account for a previously provisioned subject", async () => {
    const { prisma, users } = createPrismaMock([
      { id: "existing-user", auth0Subject: "auth0|user-a", email: "user-a@example.test" },
    ])
    const fetchImpl = profileFetch()

    const user = await resolveOrProvisionUser(
      prisma,
      { subject: "auth0|user-a", accessToken },
      { issuerBaseUrl, fetchImpl },
    )

    expect(user).toEqual({ id: "existing-user" })
    expect(users).toHaveLength(1)
    expect(fetchImpl).not.toHaveBeenCalled()
    expect(prisma.user.create).not.toHaveBeenCalled()
  })

  it("handles concurrent first logins for the same subject", async () => {
    const { prisma, users } = createPrismaMock()
    let profileRequests = 0
    let releaseProfiles
    const profilesReady = new Promise((resolve) => { releaseProfiles = resolve })
    const fetchImpl = vi.fn(async () => {
      profileRequests += 1
      if (profileRequests === 2) releaseProfiles()
      await profilesReady
      return profileResponse()
    })

    const results = await Promise.all([
      resolveOrProvisionUser(
        prisma,
        { subject: "auth0|user-a", accessToken },
        { issuerBaseUrl, fetchImpl },
      ),
      resolveOrProvisionUser(
        prisma,
        { subject: "auth0|user-a", accessToken },
        { issuerBaseUrl, fetchImpl },
      ),
    ])

    expect(results[0]).toEqual(results[1])
    expect(users).toHaveLength(1)
    expect(users[0].auth0Subject).toBe("auth0|user-a")
  })

  it.each(["existing", "demo"])("fails closed on a verified email collision with a %s account", async (kind) => {
    const legacyUser = {
      id: `${kind}-user`,
      auth0Subject: null,
      email: "user-a@example.test",
      displayName: `${kind} account`,
    }
    const { prisma, users } = createPrismaMock([legacyUser])

    await expect(resolveOrProvisionUser(
      prisma,
      { subject: "auth0|user-a", accessToken },
      { issuerBaseUrl, fetchImpl: profileFetch() },
    )).rejects.toMatchObject({ status: 409 })

    expect(users).toEqual([legacyUser])
    expect(prisma.user.findUnique.mock.calls.every(([args]) => "auth0Subject" in args.where)).toBe(true)
  })

  it("fails closed when a legacy email collides regardless of case", async () => {
    const legacyUser = {
      id: "legacy-user",
      auth0Subject: null,
      email: "User-A@Example.Test",
      displayName: "Legacy account",
    }
    const { prisma, users } = createPrismaMock([legacyUser])

    await expect(resolveOrProvisionUser(
      prisma,
      { subject: "auth0|user-a", accessToken },
      { issuerBaseUrl, fetchImpl: profileFetch() },
    )).rejects.toMatchObject({ status: 409 })

    expect(prisma.user.findFirst).toHaveBeenCalledWith({
      where: { email: { equals: "user-a@example.test", mode: "insensitive" } },
      select: { id: true },
    })
    expect(users).toEqual([legacyUser])
    expect(prisma.user.create).not.toHaveBeenCalled()
  })

  it("rejects a profile whose subject does not match the access token", async () => {
    const { prisma, users } = createPrismaMock()

    await expect(resolveOrProvisionUser(
      prisma,
      { subject: "auth0|user-a", accessToken },
      {
        issuerBaseUrl,
        fetchImpl: profileFetch(() => profileResponse({ sub: "auth0|another-user" })),
      },
    )).rejects.toMatchObject({ status: 401 })

    expect(prisma.user.create).not.toHaveBeenCalled()
    expect(users).toHaveLength(0)
  })

  it.each([
    ["missing email", { email: undefined }],
    ["unverified email", { email_verified: false }],
  ])("rejects a profile with %s", async (_label, profile) => {
    const { prisma, users } = createPrismaMock()

    await expect(resolveOrProvisionUser(
      prisma,
      { subject: "auth0|user-a", accessToken },
      { issuerBaseUrl, fetchImpl: profileFetch(() => profileResponse(profile)) },
    )).rejects.toMatchObject({ status: 403 })

    expect(prisma.user.create).not.toHaveBeenCalled()
    expect(users).toHaveLength(0)
  })
})
