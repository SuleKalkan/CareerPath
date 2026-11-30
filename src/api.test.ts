import { afterEach, describe, expect, it, vi } from "vitest";
import { addLearningResourceToRoadmap, isCourseImport } from "./api";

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

describe("addLearningResourceToRoadmap", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("posts only the resource id", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ id: "a1" }), { status: 201 }));
    vi.stubGlobal("fetch", fetchMock);
    await addLearningResourceToRoadmap("res-1");
    expect(fetchMock).toHaveBeenCalledWith("/api/roadmap/resources", expect.objectContaining({
      method: "POST",
      body: JSON.stringify({ resourceId: "res-1" }),
    }));
  });

  it("surfaces the server message when the resource is already on the roadmap", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ error: "Python for Everybody is already on your roadmap." }), { status: 409 }),
    ));
    await expect(addLearningResourceToRoadmap("res-1")).rejects.toThrow("already on your roadmap");
  });
});
