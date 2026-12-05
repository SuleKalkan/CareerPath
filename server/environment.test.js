import { describe, expect, it } from "vitest"

import { validateProductionEnvironment } from "./environment.js"

describe("validateProductionEnvironment", () => {
  it("does not require production credentials outside production", () => {
    expect(() =>
      validateProductionEnvironment({ NODE_ENV: "development" }),
    ).not.toThrow()
  })

  it("rejects missing production database variables by name", () => {
    expect(() =>
      validateProductionEnvironment({ NODE_ENV: "production" }),
    ).toThrow(
      "Missing required production environment variable(s): DATABASE_URL, DATABASE_URL_UNPOOLED.",
    )
  })

  it("rejects malformed or incomplete database connection strings without echoing values", () => {
    const secretLikeValue =
      "postgresql://user:private-test-password@db.example.test"

    expect(() =>
      validateProductionEnvironment({
        NODE_ENV: "production",

        DATABASE_URL: secretLikeValue,

        DATABASE_URL_UNPOOLED: "not-a-postgres-url",
      }),
    ).toThrow(
      "Invalid production PostgreSQL connection string(s): DATABASE_URL, DATABASE_URL_UNPOOLED.",
    )
  })

  it("accepts PostgreSQL URLs with encoded credentials and database names", () => {
    expect(() =>
      validateProductionEnvironment({
        NODE_ENV: "production",

        DATABASE_URL:
          "postgresql://app%40user:p%40ssword@db.example.test/careerpath?sslmode=require",

        DATABASE_URL_UNPOOLED:
          "postgres://app%40user:p%40ssword@db.example.test/careerpath",
      }),
    ).not.toThrow()
  })
})
