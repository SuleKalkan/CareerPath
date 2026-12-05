import { createSign, generateKeyPairSync } from "node:crypto"
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest"

const originalFetch = globalThis.fetch
const issuer = "https://careerpath-api-test.auth0.test/"
const audience = "https://api.careerpath.local"
const keyId = "api-test-key"
const { privateKey, publicKey } = generateKeyPairSync("rsa", { modulusLength: 2048 })
const publicJwk = {
  ...publicKey.export({ format: "jwk" }),
  kid: keyId,
  alg: "RS256",
  use: "sig",
}

process.env.NODE_ENV = "test"
process.env.AUTH0_ISSUER_BASE_URL = issuer
process.env.AUTH0_AUDIENCE = audience
vi.stubGlobal("fetch", async (input) => {
  const url = new URL(input instanceof Request ? input.url : String(input))
  if (url.pathname === "/.well-known/openid-configuration") {
    return new Response(JSON.stringify({
      issuer,
      jwks_uri: `${issuer}.well-known/jwks.json`,
    }), { headers: { "Content-Type": "application/json" } })
  }
  if (url.pathname === "/.well-known/jwks.json") {
    return new Response(JSON.stringify({ keys: [publicJwk] }), {
      headers: { "Content-Type": "application/json" },
    })
  }
  if (url.pathname === "/userinfo") {
    return new Response(JSON.stringify({
      sub: "auth0|new-user",
      email: "new-user@example.test",
      email_verified: true,
      name: "New User",
    }), { headers: { "Content-Type": "application/json" } })
  }
  return new Response("Not found", { status: 404 })
})

function createToken(subject) {
  const now = Math.floor(Date.now() / 1000)
  const header = Buffer.from(JSON.stringify({ alg: "RS256", typ: "JWT", kid: keyId })).toString("base64url")
  const payload = Buffer.from(JSON.stringify({
    iss: issuer,
    sub: subject,
    aud: audience,
    iat: now,
    exp: now + 300,
  })).toString("base64url")
  const signingInput = `${header}.${payload}`
  const signature = createSign("RSA-SHA256").update(signingInput).sign(privateKey).toString("base64url")
  return `${signingInput}.${signature}`
}

function makeUser(id, subject, name, suffix) {
  return {
    id,
    auth0Subject: subject,
    email: `${suffix}@example.test`,
    displayName: name,
    profile: {
      targetCareerId: `career-${suffix}`,
      targetCareer: { title: `Career ${suffix}`, careerSkills: [] },
    },
    skills: [{ skill: { name: `Skill ${suffix}`, normalizedName: `skill ${suffix}` } }],
    savedJobs: [{ jobId: `job-${suffix}` }],
    courses: [{
      id: `student-course-${suffix}`,
      courseTitle: `Course ${suffix}`,
      course: null,
    }],
    courseImports: [{
      id: `import-${suffix}`,
      status: "REVIEW_REQUIRED",
      extractedCourses: [{
        id: `extracted-${suffix}`,
        courseTitle: `Extracted ${suffix}`,
        reviewStatus: "RECOGNIZED",
        recognizedCourse: null,
      }],
    }],
  }
}

let app
let prisma
let server
let baseUrl
let users
let roadmaps

beforeAll(async () => {
  ({ app, prisma } = await import("./index.js"))
  server = app.listen(0, "127.0.0.1")
  await new Promise((resolve) => server.once("listening", resolve))
  baseUrl = `http://127.0.0.1:${server.address().port}`
})

afterAll(async () => {
  await new Promise((resolve, reject) => {
    server.close((error) => error ? reject(error) : resolve())
  })
  vi.stubGlobal("fetch", originalFetch)
  delete process.env.AUTH0_ISSUER_BASE_URL
  delete process.env.AUTH0_AUDIENCE
})

beforeEach(() => {
  vi.restoreAllMocks()
  users = {
    "auth0|user-a": makeUser("db-user-a", "auth0|user-a", "User A", "a"),
    "auth0|user-b": makeUser("db-user-b", "auth0|user-b", "User B", "b"),
  }
  roadmaps = {
    "db-user-a": {
      id: "roadmap-a",
      careerId: "career-a",
      activities: [{
        id: "activity-a",
        title: "Activity A",
        category: "SKILL",
        duration: "Flexible",
        status: "NOT_STARTED",
        description: "Owned by A",
        skill: null,
        position: 0,
      }],
    },
    "db-user-b": {
      id: "roadmap-b",
      careerId: "career-b",
      activities: [{
        id: "activity-b",
        title: "Activity B",
        category: "SKILL",
        duration: "Flexible",
        status: "NOT_STARTED",
        description: "Owned by B",
        skill: null,
        position: 0,
      }],
    },
  }

  vi.spyOn(prisma.user, "findUnique").mockImplementation(async ({ where, select }) => {
    const user = users[where.auth0Subject]
    return user ? (select ? { id: user.id } : user) : null
  })
  vi.spyOn(prisma.user, "findFirst").mockResolvedValue(null)
  vi.spyOn(prisma.roadmap, "findUnique").mockImplementation(async ({ where }) => (
    roadmaps[where.userId_careerId.userId] || null
  ))
  vi.spyOn(prisma.jobOpportunity, "findMany").mockResolvedValue([])
})

async function apiRequest(path, subject, { method = "GET", headers = {}, body } = {}) {
  return originalFetch(`${baseUrl}${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${createToken(subject)}`,
      ...headers,
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  })
}

describe("authenticated user data isolation", () => {
  it("serves only allowlisted, unlinked demo profiles without writing demo records", async () => {
    const demoMaya = makeUser("seeded-maya", null, "Maya Thompson", "demo-maya")
    const demoUser = makeUser("seeded-jordan", null, "Jordan Lee", "demo")
    demoUser.profile.university = "CareerPath Demo University"
    demoUser.profile.college = "College of Computing"
    demoUser.profile.concentration = "Software Engineering"
    demoUser.profile.academicLevel = "Sophomore"
    demoUser.profile.expectedGraduation = new Date("2028-05-15T00:00:00.000Z")
    demoUser.savedJobs = [{ jobId: "demo-job" }]
    roadmaps["seeded-jordan"] = {
      id: "demo-roadmap",
      careerId: "career-demo",
      activities: [{
        id: "demo-activity",
        title: "Demo activity",
        category: "SKILL",
        duration: "Flexible",
        status: "NOT_STARTED",
        description: "Demo roadmap data",
        skill: null,
        position: 0,
      }],
    }
    const findUnique = vi.spyOn(prisma.user, "findUnique").mockImplementation(async ({ where, select }) => {
      if (where.id === "10000000-0000-4000-8000-000000000001") {
        expect(where.auth0Subject).toBeNull()
        return select ? { id: demoMaya.id } : demoMaya
      }
      if (where.id === "10000000-0000-4000-8000-000000000002") {
        expect(where.auth0Subject).toBeNull()
        return select ? { id: demoUser.id } : demoUser
      }
      return users[where.auth0Subject] || null
    })
    const savedJobWrite = vi.spyOn(prisma.savedJob, "upsert").mockResolvedValue({})

    const response = await originalFetch(`${baseUrl}/api/demo/jordan`)
    const data = await response.json()

    expect(response.status).toBe(200)
    expect(response.headers.get("cache-control")).toBe("no-store")
    expect(data.user.displayName).toBe("Jordan Lee")
    expect(data.user.university).toBe("CareerPath Demo University")
    expect(data.user.expectedGraduation).toBe("2028-05-15")
    expect(data.savedJobIds).toEqual(["demo-job"])
    expect(data.roadmap[0].description).toBe("Demo roadmap data")
    expect(findUnique).toHaveBeenCalledWith(expect.objectContaining({
      where: {
        id: "10000000-0000-4000-8000-000000000002",
        auth0Subject: null,
      },
    }))
    expect(savedJobWrite).not.toHaveBeenCalled()

    const mayaResponse = await originalFetch(`${baseUrl}/api/demo/maya`)
    const mayaData = await mayaResponse.json()
    expect(mayaResponse.status).toBe(200)
    expect(mayaData.user.displayName).toBe("Maya Thompson")

    const unknownDemo = await originalFetch(`${baseUrl}/api/demo/not-a-student`)
    expect(unknownDemo.status).toBe(404)
  })

  it("returns each subject's own profile, skills, saved jobs, roadmap, courses, and imports", async () => {
    const responseA = await apiRequest("/api/bootstrap", "auth0|user-a")
    const responseB = await apiRequest("/api/bootstrap", "auth0|user-b")
    const dataA = await responseA.json()
    const dataB = await responseB.json()

    expect(dataA.user.id).toBe("db-user-a")
    expect(dataA.profileSkills).toEqual(["Skill a"])
    expect(dataA.savedJobIds).toEqual(["job-a"])
    expect(dataA.roadmap[0].description).toBe("Owned by A")
    expect(dataA.completedCourses[0].courseTitle).toBe("Course a")
    expect(dataA.courseImport.id).toBe("import-a")
    expect(dataB.user.id).toBe("db-user-b")
    expect(dataB.profileSkills).toEqual(["Skill b"])
    expect(dataB.savedJobIds).toEqual(["job-b"])
    expect(dataB.roadmap[0].description).toBe("Owned by B")
    expect(dataB.completedCourses[0].courseTitle).toBe("Course b")
    expect(dataB.courseImport.id).toBe("import-b")
  })

  it("ignores forged user IDs when modifying skills and saved jobs", async () => {
    vi.spyOn(prisma.skill, "upsert").mockResolvedValue({ id: "skill-new", name: "New skill" })
    const skillUpsert = vi.spyOn(prisma.studentSkill, "upsert").mockResolvedValue({})
    const skillDelete = vi.spyOn(prisma.studentSkill, "deleteMany").mockResolvedValue({ count: 1 })
    vi.spyOn(prisma.jobOpportunity, "findFirst").mockResolvedValue({ id: "job-public" })
    const savedJobUpsert = vi.spyOn(prisma.savedJob, "upsert").mockResolvedValue({})
    const savedJobDelete = vi.spyOn(prisma.savedJob, "deleteMany").mockResolvedValue({ count: 1 })

    const skillResponse = await apiRequest("/api/profile/skills?userId=db-user-b", "auth0|user-a", {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-User-Id": "db-user-b" },
      body: { name: "New skill", userId: "db-user-b" },
    })
    expect(skillResponse.status).toBe(201)
    expect(skillUpsert.mock.calls[0][0].create.userId).toBe("db-user-a")

    const deleteSkillResponse = await apiRequest("/api/profile/skills/new-skill?userId=db-user-b", "auth0|user-a", {
      method: "DELETE",
      headers: { "X-User-Id": "db-user-b" },
    })
    expect(deleteSkillResponse.status).toBe(204)
    expect(skillDelete.mock.calls[0][0].where.userId).toBe("db-user-a")

    const saveResponse = await apiRequest("/api/jobs/job-public/saved", "auth0|user-a", {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-User-Id": "db-user-b" },
      body: { userId: "db-user-b" },
    })
    expect(saveResponse.status).toBe(204)
    expect(savedJobUpsert.mock.calls[0][0].create.userId).toBe("db-user-a")

    const unsaveResponse = await apiRequest("/api/jobs/job-public/saved?userId=db-user-b", "auth0|user-a", {
      method: "DELETE",
      headers: { "X-User-Id": "db-user-b" },
    })
    expect(unsaveResponse.status).toBe(204)
    expect(savedJobDelete.mock.calls[0][0].where.userId).toBe("db-user-a")
  })

  it("scopes roadmap activity reads and writes through the authenticated user's roadmap", async () => {
    const updateMany = vi.spyOn(prisma.roadmapActivity, "updateMany").mockImplementation(async ({ where }) => ({
      count: where.roadmapId === "roadmap-a" && where.id === "activity-a" ? 1 : 0,
    }))
    const findUnique = vi.spyOn(prisma.roadmapActivity, "findUnique").mockResolvedValue({
      id: "activity-a",
      title: "Activity A",
      category: "SKILL",
      duration: "Flexible",
      status: "COMPLETED",
      description: "Owned by A",
      skill: null,
    })
    const deleteMany = vi.spyOn(prisma.roadmapActivity, "deleteMany").mockImplementation(async ({ where }) => ({
      count: where.roadmapId === "roadmap-a" && where.id === "activity-a" ? 1 : 0,
    }))

    const forbiddenUpdate = await apiRequest("/api/roadmap/activities/activity-b", "auth0|user-a", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: { status: "Completed", userId: "db-user-b" },
    })
    expect(forbiddenUpdate.status).toBe(404)
    expect(updateMany.mock.calls[0][0].where).toEqual({ id: "activity-b", roadmapId: "roadmap-a" })
    expect(findUnique).not.toHaveBeenCalled()

    const ownUpdate = await apiRequest("/api/roadmap/activities/activity-a", "auth0|user-a", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: { status: "Completed" },
    })
    expect(ownUpdate.status).toBe(200)
    expect(findUnique.mock.calls[0][0].where).toEqual({ id: "activity-a", roadmapId: "roadmap-a" })

    const forbiddenDelete = await apiRequest("/api/roadmap/activities/activity-b", "auth0|user-a", {
      method: "DELETE",
    })
    expect(forbiddenDelete.status).toBe(404)
    expect(deleteMany.mock.calls[0][0].where).toEqual({ id: "activity-b", roadmapId: "roadmap-a" })
  })

  it("scopes import confirmation and deletion through the authenticated user", async () => {
    const transaction = {
      courseImport: {
        findFirst: vi.fn(async ({ where }) => (
          where.id === "import-b" && where.userId === "db-user-a" ? null : null
        )),
      },
    }
    vi.spyOn(prisma, "$transaction").mockImplementation(async (callback) => callback(transaction))
    const deleteMany = vi.spyOn(prisma.courseImport, "deleteMany").mockResolvedValue({ count: 0 })

    const confirmResponse = await apiRequest("/api/profile/course-imports/import-b/confirm", "auth0|user-a", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: { courses: [{ id: "course-b", courseTitle: "Course B" }] },
    })
    expect(confirmResponse.status).toBe(404)
    expect(transaction.courseImport.findFirst.mock.calls[0][0].where).toEqual({
      id: "import-b",
      userId: "db-user-a",
    })

    const deleteResponse = await apiRequest("/api/profile/course-imports/import-b", "auth0|user-a", {
      method: "DELETE",
    })
    expect(deleteResponse.status).toBe(404)
    expect(deleteMany.mock.calls[0][0].where).toEqual({ id: "import-b", userId: "db-user-a" })
  })

  it("keeps the existing demo records unchanged when a new subject is provisioned", async () => {
    const demoUser = makeUser("seeded-jordan", "auth0|not-linked", "Jordan Lee", "demo")
    const original = structuredClone(demoUser)
    const newUser = makeUser("new-db-user", "auth0|new-user", "New User", "new")
    const findUnique = vi.spyOn(prisma.user, "findUnique").mockImplementation(async ({ where, select }) => {
      if (where.auth0Subject === "auth0|new-user") {
        return select ? null : newUser
      }
      return null
    })
    const create = vi.spyOn(prisma.user, "create").mockResolvedValue({ id: "new-db-user" })

    const response = await apiRequest("/api/bootstrap", "auth0|new-user")

    expect(response.status).toBe(200)
    expect(findUnique.mock.calls.every(([args]) => args.where.auth0Subject === "auth0|new-user")).toBe(true)
    expect(create.mock.calls[0][0].data).toEqual({
      auth0Subject: "auth0|new-user",
      email: "new-user@example.test",
      displayName: "New User",
    })
    expect(demoUser).toEqual(original)
  })
})
