export type Job = {
  id: string;
  title: string;
  company: string;
  location: string;
  type: string;
  posted: string;
  logo: string;
  logoClass: string;
  requiredSkills: string[];
  description: string;
  match: number;
  skills: string[];
  missing: string[];
};

export type RoadmapItem = {
  id: string;
  title: string;
  category: string;
  duration: string;
  status: "Completed" | "In progress" | "Not started";
  description: string;
  skill?: string;
  learningResourceId?: string;
  url?: string;
};

export type LearningResource = {
  id: string;
  title: string;
  provider: string;
  type: "Course" | "Certification";
  description: string;
  url: string;
  skills: string[];
};

export type ExtractedCourse = {
  id: string;
  courseTitle: string;
  skills: string[];
  reviewStatus: string;
};

export type CompletedCourse = {
  id: string;
  courseTitle: string;
  skills: string[];
};

export type AppData = {
  user: {
    id: string;
    displayName: string;
    career: string | null;
    university: string | null;
    college: string | null;
    concentration: string | null;
    academicLevel: string | null;
    expectedGraduation: string | null;
  };
  profileSkills: string[];
  savedJobIds: string[];
  careerSkills: string[];
  roadmap: RoadmapItem[];
  learningResources: LearningResource[];
  jobs: Job[];
  courseImport: {
    id: string;
    status: string;
    extractedCourses: ExtractedCourse[];
  } | null;
  completedCourses: CompletedCourse[];
};

export type CourseImport = NonNullable<AppData["courseImport"]>;

export type CourseConfirmation = Pick<ExtractedCourse, "id" | "courseTitle">;

export type CourseConfirmationResult = {
  added: number;
  skipped: number;
  roadmapActivitiesAdded: number;
  alreadyConfirmed: boolean;
  courseImport: CourseImport;
};

export type DemoStudentId = "maya" | "jordan";
export type ApiSession =
  | { mode: "demo"; demoStudentId: DemoStudentId }
  | { mode: "authenticated"; getAccessToken: () => Promise<string> };

export const demoStudents: { id: DemoStudentId; name: string }[] = [
  { id: "maya", name: "Maya Thompson" },
  { id: "jordan", name: "Jordan Lee" },
];

const demoFallbackData: Record<DemoStudentId, AppData> = {
  maya: {
    user: {
      id: "10000000-0000-4000-8000-000000000001",
      displayName: "Maya Thompson",
      career: "Cybersecurity Analyst",
      university: "CareerPath Demo University",
      college: "College of Computing",
      concentration: "Cybersecurity",
      academicLevel: "Junior",
      expectedGraduation: "2027-05-15",
    },
    profileSkills: ["Python"],
    savedJobIds: [],
    careerSkills: ["Python", "Networking", "Linux", "SIEM", "Risk analysis"],
    roadmap: [
      {
        id: "demo-roadmap-1",
        title: "Python for Security Automation",
        category: "Skill",
        duration: "4 weeks",
        status: "Completed",
        description: "Build scripts for log analysis and security automation.",
        skill: "Python",
      },
      {
        id: "demo-roadmap-2",
        title: "Networking Basics",
        category: "Networking",
        duration: "4 weeks",
        status: "Not started",
        description: "Learn TCP/IP, routing, DNS, and network security fundamentals.",
        skill: "Networking",
      },
    ],
    jobs: [
      {
        id: "demo-job-1",
        title: "Cybersecurity Analyst Intern",
        company: "Northstar Security",
        location: "Remote",
        type: "Internship",
        posted: "today",
        logo: "NS",
        logoClass: "logo-teal",
        requiredSkills: ["Python", "Networking", "Linux", "SIEM", "Risk analysis"],
        description: "Help monitor security alerts, investigate events, and improve detection workflows.",
        match: 20,
        skills: ["Python"],
        missing: ["Networking", "Linux", "SIEM", "Risk analysis"],
      },
      {
        id: "demo-job-2",
        title: "IT Support Specialist",
        company: "Blue Harbor University",
        location: "Boston, MA",
        type: "Full-time",
        posted: "2 days ago",
        logo: "BH",
        logoClass: "logo-blue",
        requiredSkills: ["Networking", "Troubleshooting", "Customer service"],
        description: "Support faculty and students with campus networking and computing issues.",
        match: 0,
        skills: [],
        missing: ["Networking", "Troubleshooting", "Customer service"],
      },
    ],
    courseImport: null,
    completedCourses: [],
  },
  jordan: {
    user: {
      id: "10000000-0000-4000-8000-000000000002",
      displayName: "Jordan Lee",
      career: "Software Engineer",
      university: "CareerPath Demo University",
      college: "College of Computing",
      concentration: "Software Engineering",
      academicLevel: "Sophomore",
      expectedGraduation: "2028-05-15",
    },
    profileSkills: ["Networking", "Linux", "Python", "SQL", "AWS Cloud"],
    savedJobIds: ["60000000-0000-4000-8000-000000000004"],
    careerSkills: ["Python", "React", "Git", "Data structures", "SQL", "AWS Cloud"],
    roadmap: [
      {
        id: "a1000000-0000-4000-8000-000000000005",
        title: "Review data structures",
        category: "Skill",
        duration: "3 weeks",
        status: "In progress",
        description: "Solve practice problems involving arrays, maps, trees, and runtime analysis.",
        skill: "Data structures",
      },
      {
        id: "a1000000-0000-4000-8000-000000000006",
        title: "Build a React portfolio project",
        category: "Project",
        duration: "4 weeks",
        status: "Not started",
        description: "Ship a small accessible interface and document its implementation.",
        skill: "React",
      },
    ],
    jobs: [
      {
        id: "60000000-0000-4000-8000-000000000004",
        title: "Cloud Support Associate",
        company: "Red Ventures",
        location: "Fort Mill, SC",
        type: "Entry level",
        posted: "today",
        logo: "RV",
        logoClass: "logo-blue",
        requiredSkills: ["Linux", "Git", "AWS Cloud"],
        description: "Help maintain cloud systems and work with engineering teams to investigate technical issues.",
        match: 67,
        skills: ["Linux", "AWS Cloud"],
        missing: ["Git"],
      },
    ],
    courseImport: null,
    completedCourses: [],
  },
};

const demoDataCache = new Map<DemoStudentId, AppData>();

function refreshDemoJobMatches(data: AppData): void {
  const acquiredSkills = new Set([
    ...data.profileSkills,
    ...data.completedCourses.flatMap((course) => course.skills),
    ...data.roadmap
      .filter((activity) => activity.status === "Completed" && activity.skill)
      .map((activity) => activity.skill as string),
  ].map((skill) => skill.trim().toLowerCase()));

  for (const job of data.jobs) {
    job.skills = job.requiredSkills.filter((skill) => acquiredSkills.has(skill.trim().toLowerCase()));
    job.missing = job.requiredSkills.filter((skill) => !acquiredSkills.has(skill.trim().toLowerCase()));
    job.match = job.requiredSkills.length
      ? Math.round((job.skills.length / job.requiredSkills.length) * 100)
      : 0;
  }
}

function getDemoData(session: ApiSession): AppData {
  if (session.mode !== "demo") throw new Error("Demo data is not available in authenticated mode.");
  const data = demoDataCache.get(session.demoStudentId);
  if (!data) throw new Error("Demo data has not been loaded.");
  refreshDemoJobMatches(data);
  return data;
}

async function request<T>(
  path: string,
  session: Extract<ApiSession, { mode: "authenticated" }>,
  method = "GET",
  body?: unknown,
): Promise<T> {
  const accessToken = await session.getAccessToken();
  const response = await fetch(`/api${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      ...(body === undefined ? {} : { "Content-Type": "application/json" }),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (!response.ok) {
    const result = await response.json().catch(() => null) as { error?: string } | null;
    throw new Error(result?.error || `API request failed (${response.status}).`);
  }
  if (response.status === 204) return undefined as T;
  return response.json() as Promise<T>;
}

function parseUploadResponse(xhr: XMLHttpRequest): CourseImport {
  let result: unknown;
  try {
    result = JSON.parse(xhr.responseText);
  } catch {
    throw new Error("The course upload service returned an invalid response.");
  }
  if (xhr.status < 200 || xhr.status >= 300) {
    const message = result && typeof result === "object" && "error" in result
      ? String(result.error)
      : `Course upload failed (${xhr.status}).`;
    throw new Error(message);
  }
  if (!isCourseImport(result)) {
    throw new Error("The course upload service returned an invalid response.");
  }
  return result;
}

export function isCourseImport(value: unknown): value is CourseImport {
  if (!value || typeof value !== "object") return false;
  const allowedImportFields = ["id", "status", "extractedCourses"];
  if (Object.keys(value).some((key) => !allowedImportFields.includes(key))) return false;
  if (
    !("id" in value) || typeof value.id !== "string"
    || !("status" in value) || typeof value.status !== "string"
    || !("extractedCourses" in value) || !Array.isArray(value.extractedCourses)
  ) {
    return false;
  }
  return value.extractedCourses.every((course) => {
    if (!course || typeof course !== "object") return false;
    const allowedCourseFields = ["id", "courseTitle", "skills", "reviewStatus"];
    const hasCourseFields = (
      !Object.keys(course).some((key) => !allowedCourseFields.includes(key))
      && "id" in course && typeof course.id === "string"
      && "courseTitle" in course && typeof course.courseTitle === "string"
      && "skills" in course && Array.isArray(course.skills) && course.skills.every((skill: unknown) => typeof skill === "string")
      && "reviewStatus" in course && typeof course.reviewStatus === "string"
    );
    return hasCourseFields;
  });
}

export function uploadCourseFileForExtraction(
  session: ApiSession,
  file: File,
  onProcessing?: () => void,
): Promise<CourseImport> {
  if (session.mode === "demo") {
    onProcessing?.();
    const courseImport: CourseImport = {
      id: "demo-course-import",
      status: "READY_FOR_REVIEW",
      extractedCourses: [
        {
          id: "demo-course-1",
          courseTitle: "Introduction to Computer Networks",
          skills: ["Networking"],
          reviewStatus: "RECOGNIZED",
        },
      ],
    };
    getDemoData(session).courseImport = courseImport;
    return Promise.resolve(structuredClone(courseImport));
  }

  return session.getAccessToken().then((accessToken) => new Promise((resolve, reject) => {
    const formData = new FormData();
    formData.append("file", file);
    const xhr = new XMLHttpRequest();
    xhr.open("POST", "/api/profile/course-imports");
    xhr.setRequestHeader("Authorization", `Bearer ${accessToken}`);
    xhr.upload.addEventListener("load", () => onProcessing?.(), { once: true });
    xhr.addEventListener("load", () => {
      try {
        resolve(parseUploadResponse(xhr));
      } catch (error) {
        reject(error);
      }
    }, { once: true });
    xhr.addEventListener("error", () => reject(new Error("Course upload failed because the server could not be reached.")), { once: true });
    xhr.addEventListener("abort", () => reject(new Error("Course upload was canceled.")), { once: true });
    xhr.send(formData);
  }));
}

export async function loadAppData(session: ApiSession): Promise<AppData> {
  if (session.mode === "demo") {
    const cachedData = demoDataCache.get(session.demoStudentId);
    if (cachedData) {
      refreshDemoJobMatches(cachedData);
      return structuredClone(cachedData);
    }
    let data: AppData;
    try {
      data = await fetch(`/api/demo/${session.demoStudentId}`).then(async (response) => {
        if (!response.ok) throw new Error(`Demo data request failed (${response.status}).`);
        return response.json() as Promise<AppData>;
      });
    } catch (error) {
      console.warn("Could not load the seeded demo profile; using its local demo fixture.", error);
      data = structuredClone(demoFallbackData[session.demoStudentId]);
    }
    refreshDemoJobMatches(data);
    demoDataCache.set(session.demoStudentId, data);
    return structuredClone(data);
  }
  return request<AppData>("/bootstrap", session);
}

export async function saveJob(session: ApiSession, id: string): Promise<void> {
  if (session.mode === "demo") {
    const data = getDemoData(session);
    if (!data.savedJobIds.includes(id)) data.savedJobIds.push(id);
    return;
  }
  await request<void>(`/jobs/${id}/saved`, session, "POST");
}

export async function unsaveJob(session: ApiSession, id: string): Promise<void> {
  if (session.mode === "demo") {
    const data = getDemoData(session);
    data.savedJobIds = data.savedJobIds.filter((jobId) => jobId !== id);
    return;
  }
  await request<void>(`/jobs/${id}/saved`, session, "DELETE");
}

export async function createRoadmapActivity(
  session: ApiSession,
  activity: Omit<RoadmapItem, "id" | "status">,
): Promise<RoadmapItem> {
  if (session.mode === "demo") {
    const data = getDemoData(session);
    const created = { ...activity, id: `demo-roadmap-${Date.now()}`, status: "Not started" as const };
    data.roadmap.push(created);
    return structuredClone(created);
  }
  return request<RoadmapItem>("/roadmap/activities", session, "POST", activity);
}

export async function updateRoadmapActivity(
  session: ApiSession,
  id: string,
  status: RoadmapItem["status"],
): Promise<RoadmapItem> {
  if (session.mode === "demo") {
    const data = getDemoData(session);
    const activity = data.roadmap.find((item) => item.id === id);
    if (!activity) throw new Error("The roadmap activity could not be found.");
    activity.status = status;
    return structuredClone(activity);
  }
  return request<RoadmapItem>(`/roadmap/activities/${id}`, session, "PATCH", { status });
}

export async function deleteRoadmapActivity(session: ApiSession, id: string): Promise<void> {
  if (session.mode === "demo") {
    const data = getDemoData(session);
    data.roadmap = data.roadmap.filter((item) => item.id !== id);
    return;
  }
  await request<void>(`/roadmap/activities/${id}`, session, "DELETE");
}

export async function addProfileSkill(session: ApiSession, name: string): Promise<{ name: string }> {
  if (session.mode === "demo") {
    const data = getDemoData(session);
    const trimmed = name.trim();
    if (!data.profileSkills.some((skill) => skill.toLowerCase() === trimmed.toLowerCase())) {
      data.profileSkills.push(trimmed);
    }
    return { name: trimmed };
  }
  return request<{ name: string }>("/profile/skills", session, "POST", { name });
}

export async function removeProfileSkill(session: ApiSession, name: string): Promise<void> {
  if (session.mode === "demo") {
    const data = getDemoData(session);
    data.profileSkills = data.profileSkills.filter(
      (skill) => skill.trim().toLowerCase() !== name.trim().toLowerCase(),
    );
    return;
  }
  await request<void>(`/profile/skills/${encodeURIComponent(name.trim().toLowerCase())}`, session, "DELETE");
}

export async function removeCourseFile(session: ApiSession, id: string): Promise<void> {
  if (session.mode === "demo") {
    const data = getDemoData(session);
    if (data.courseImport?.id === id) data.courseImport = null;
    return;
  }
  await request<void>(`/profile/course-imports/${encodeURIComponent(id)}`, session, "DELETE");
}

export async function confirmCourseImport(
  session: ApiSession,
  id: string,
  courses: CourseConfirmation[],
): Promise<CourseConfirmationResult> {
  if (session.mode === "demo") {
    const data = getDemoData(session);
    const courseImport: CourseImport = data.courseImport || {
      id,
      status: "READY_FOR_REVIEW",
      extractedCourses: courses.map((course) => ({
        ...course,
        skills: ["Networking"],
        reviewStatus: "CONFIRMED",
      })),
    };
    data.courseImport = courseImport;
    return {
      added: courses.length,
      skipped: 0,
      roadmapActivitiesAdded: courses.length,
      alreadyConfirmed: false,
      courseImport,
    };
  }
  return request<CourseConfirmationResult>(
    `/profile/course-imports/${encodeURIComponent(id)}/confirm`,
    session,
    "POST",
    { courses },
  );
}
export async function addLearningResourceToRoadmap(
  session: ApiSession,
  resourceId: string,
): Promise<RoadmapItem> {
  if (session.mode === "demo") {
    const data = getDemoData(session);
    const resource = data.learningResources.find((item) => item.id === resourceId);

    if (!resource) {
      throw new Error("Learning resource could not be found.");
    }

    const activity: RoadmapItem = {
      id: `demo-roadmap-${Date.now()}`,
      title: resource.title,
      category: "Course",
      duration: resource.type === "Certification" ? "Certificate program" : "Self-paced",
      status: "Not started",
      description: resource.description,
      learningResourceId: resource.id,
      url: resource.url,
      skill: resource.skills[0],
    };

    data.roadmap.push(activity);
    return structuredClone(activity);
  }

  return request<RoadmapItem>("/roadmap/resources", session, "POST", { resourceId });
}
