-- CreateEnum
CREATE TYPE "learning_resource_type" AS ENUM ('COURSE', 'CERTIFICATION');

-- CreateTable
CREATE TABLE "learning_resources" (
    "id" UUID NOT NULL,
    "title" VARCHAR(100) NOT NULL,
    "provider" VARCHAR(80) NOT NULL DEFAULT 'Coursera',
    "type" "learning_resource_type" NOT NULL,
    "description" VARCHAR(240) NOT NULL,
    "url" VARCHAR(2048) NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "learning_resources_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "learning_resource_skills" (
    "learning_resource_id" UUID NOT NULL,
    "skill_id" UUID NOT NULL,
    CONSTRAINT "learning_resource_skills_pkey" PRIMARY KEY ("learning_resource_id","skill_id")
);

-- AlterTable
ALTER TABLE "roadmap_activities" ADD COLUMN "learning_resource_id" UUID;

-- CreateIndex
CREATE UNIQUE INDEX "learning_resources_provider_url_key" ON "learning_resources"("provider", "url");
CREATE INDEX "learning_resource_skills_skill_id_idx" ON "learning_resource_skills"("skill_id");
CREATE UNIQUE INDEX "roadmap_activities_roadmap_id_learning_resource_id_key" ON "roadmap_activities"("roadmap_id", "learning_resource_id");

-- AddForeignKey
ALTER TABLE "learning_resource_skills" ADD CONSTRAINT "learning_resource_skills_learning_resource_id_fkey" FOREIGN KEY ("learning_resource_id") REFERENCES "learning_resources"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "learning_resource_skills" ADD CONSTRAINT "learning_resource_skills_skill_id_fkey" FOREIGN KEY ("skill_id") REFERENCES "skills"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "roadmap_activities" ADD CONSTRAINT "roadmap_activities_learning_resource_id_fkey" FOREIGN KEY ("learning_resource_id") REFERENCES "learning_resources"("id") ON DELETE SET NULL ON UPDATE CASCADE;
