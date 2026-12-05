ALTER TABLE "users"
    ADD COLUMN "auth0_subject" VARCHAR(255);

CREATE UNIQUE INDEX "users_auth0_subject_key"
    ON "users"("auth0_subject");
