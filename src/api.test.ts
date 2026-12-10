import { afterEach, describe, expect, it, vi } from "vitest";
import {
  addLearningResourceToRoadmap,
  isCourseImport,
  loadAppData,
  saveJob,
  uploadCourseFileForExtraction,
} from "./api";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("isCourseImport", () => {
  it("accepts a class-name-and-skills-only response", () => {
    expect(isCourseImport({
      id: "import-1",
      status: "REVIEW_REQUIRED",
      extractedCourses: [{
        id: "course-1",
        courseTitle: "Data Structures",
        skills: ["Data structures", "Algorithms"],
        reviewStatus: "RECOGNIZED",
      }],
    })).toBe(true);
  });

  it("rejects transcript details in import responses", () => {
    expect(isCourseImport({
      id: "import-1",
      status: "REVIEW_REQUIRED",
      extractedCourses: [{
        id: "course-1",
        courseTitle: "Data Structures",
        skills: [],
        reviewStatus: "RECOGNIZED",
        grade: "A",
      }],
    })).toBe(false);
  });
});

describe("API sessions", () => {
  it("attaches an access token to course uploads", async () => {
    const listeners = new Map<string, EventListenerOrEventListenerObject>();
    let xhr: MockXhr | undefined;
    class MockXhr {
      status = 201;
      responseText = JSON.stringify({
        id: "import-1",
        status: "REVIEW_REQUIRED",
        extractedCourses: [],
      });
      upload = { addEventListener: vi.fn() };
      open = vi.fn();
      setRequestHeader = vi.fn();
      addEventListener = vi.fn((type: string, listener: EventListenerOrEventListenerObject) => {
        listeners.set(type, listener);
      });
      send = vi.fn(() => {
        const listener = listeners.get("load");
        if (typeof listener === "function") listener(new Event("load"));
        else listener?.handleEvent(new Event("load"));
      });

      constructor() {
        xhr = this;
      }
    }
    vi.stubGlobal("XMLHttpRequest", MockXhr);
    const session = {
      mode: "authenticated" as const,
      getAccessToken: vi.fn(async () => "verified-access-token"),
    };

    await uploadCourseFileForExtraction(
      session,
      new File(["Course Name,Grade"], "courses.csv", { type: "text/csv" }),
    );

    if (!xhr) throw new Error("The course upload did not create an XMLHttpRequest.");
    expect(xhr.open).toHaveBeenCalledWith("POST", "/api/profile/course-imports");
    expect(xhr.setRequestHeader).toHaveBeenCalledWith("Authorization", "Bearer verified-access-token");
    expect(session.getAccessToken).toHaveBeenCalledOnce();
  });

  it("attaches the authenticated user's token and never falls back to demo data", async () => {
    const fetchMock = vi.fn(async (_input: string | URL | Request, _init?: RequestInit) => (
      new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401,
        headers: { "Content-Type": "application/json" },
      })
    ));
    vi.stubGlobal("fetch", fetchMock);
    const session = {
      mode: "authenticated" as const,
      getAccessToken: vi.fn(async () => "verified-access-token"),
    };

    await expect(loadAppData(session)).rejects.toThrow("Unauthorized");
    await expect(saveJob(session, "job-1")).rejects.toThrow("Unauthorized");

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock.mock.calls[0][1]?.headers).toEqual({
      Authorization: "Bearer verified-access-token",
    });
    expect(session.getAccessToken).toHaveBeenCalledTimes(2);
  });

  it("keeps local demo interactions separate for each student", async () => {
    const fetchMock = vi.fn(async (input: string | URL | Request) => {
      const demoStudentId = String(input).endsWith("/jordan") ? "jordan" : "maya";
      return new Response(JSON.stringify({
        user: {
          id: demoStudentId === "maya" ? "demo-maya" : "demo-jordan",
          displayName: demoStudentId === "maya" ? "Maya Thompson" : "Jordan Lee",
          career: null,
          university: "CareerPath Demo University",
          college: null,
          concentration: null,
          academicLevel: null,
          expectedGraduation: null,
        },
        profileSkills: [],
        savedJobIds: [],
        careerSkills: [],
        roadmap: [],
        jobs: [],
        courseImport: null,
        completedCourses: [],
      }));
    });
    vi.stubGlobal("fetch", fetchMock);
    const mayaSession = { mode: "demo" as const, demoStudentId: "maya" as const };
    const jordanSession = { mode: "demo" as const, demoStudentId: "jordan" as const };
    const maya = await loadAppData(mayaSession);
    const jordan = await loadAppData(jordanSession);

    await saveJob(mayaSession, "demo-job-1");

    expect((await loadAppData(mayaSession)).savedJobIds).toContain("demo-job-1");
    expect((await loadAppData(jordanSession)).savedJobIds).not.toContain("demo-job-1");
    expect(maya.user.displayName).toBe("Maya Thompson");
    expect(jordan.user.displayName).toBe("Jordan Lee");
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock).toHaveBeenNthCalledWith(1, "/api/demo/maya");
        expect(fetchMock).toHaveBeenNthCalledWith(2, "/api/demo/jordan");
  });

  it("recomputes offline demo job matches after a roadmap skill is completed", async () => {
    vi.resetModules();
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("database unavailable")));
    const { loadAppData: loadFreshAppData, updateRoadmapActivity: updateFreshRoadmapActivity } = await import("./api");
    const session = { mode: "demo" as const, demoStudentId: "maya" as const };

    expect((await loadFreshAppData(session)).jobs[0].match).toBe(20);
    await updateFreshRoadmapActivity(session, "demo-roadmap-2", "Completed");

    const updated = await loadFreshAppData(session);
    expect(updated.jobs[0].match).toBe(40);
    expect(updated.jobs[0].skills).toContain("Networking");
    expect(updated.jobs[0].missing).not.toContain("Networking");
  });
});

describe("addLearningResourceToRoadmap", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("posts only the resource id", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ id: "a1" }), { status: 201 }));
    vi.stubGlobal("fetch", fetchMock);
    const session = {
      mode: "authenticated" as const,
      getAccessToken: vi.fn(async () => "verified-access-token"),
    };
    await addLearningResourceToRoadmap(session, "res-1");
    expect(fetchMock).toHaveBeenCalledWith("/api/roadmap/resources", expect.objectContaining({
      method: "POST",
      body: JSON.stringify({ resourceId: "res-1" }),
    }));
  });

  it("surfaces the server message when the resource is already on the roadmap", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ error: "Python for Everybody is already on your roadmap." }), { status: 409 }),
    ));
    const session = {
      mode: "authenticated" as const,
      getAccessToken: vi.fn(async () => "verified-access-token"),
    };
    await expect(addLearningResourceToRoadmap(session, "res-1")).rejects.toThrow("already on your roadmap");
  });
});
