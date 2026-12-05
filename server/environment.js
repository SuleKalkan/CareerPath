const requiredProductionDatabaseVariables = [
  "DATABASE_URL",
  "DATABASE_URL_UNPOOLED",
]

function isValidPostgresConnectionString(value) {
  let url

  try {
    url = new URL(value)
  } catch {
    return false
  }

  if (
    !["postgres:", "postgresql:"].includes(url.protocol) ||
    !url.hostname ||
    !url.pathname ||
    url.pathname === "/" ||
    url.hash
  ) {
    return false
  }

  try {
    return (
      decodeURIComponent(url.username).trim() !== "" &&
      decodeURIComponent(url.password).trim() !== "" &&
      decodeURIComponent(url.pathname.slice(1)).trim() !== ""
    )
  } catch {
    return false
  }
}

export function validateProductionEnvironment(env = process.env) {
  if (env.NODE_ENV !== "production") return

  const missing = requiredProductionDatabaseVariables.filter(
    (name) => typeof env[name] !== "string" || env[name].trim() === "",
  )

  if (missing.length > 0) {
    throw new Error(
      `Missing required production environment variable(s): ${missing.join(", ")}.`,
    )
  }

  const invalid = requiredProductionDatabaseVariables.filter(
    (name) => !isValidPostgresConnectionString(env[name]),
  )

  if (invalid.length > 0) {
    throw new Error(
      `Invalid production PostgreSQL connection string(s): ${invalid.join(", ")}.`,
    )
  }
}
