import { execFileSync } from "node:child_process"

const trackedFiles = execFileSync("git", ["ls-files", "-z"], {
  encoding: "utf8",
})

const disallowedEnvironmentFiles = trackedFiles

  .split("\0")

  .filter(Boolean)

  .filter((file) => {
    const isEnvironmentFile =
      /(?:^|\/)\.env(?:$|\.)/i.test(file) ||
      /(?:^|\/)\.envrc(?:$|\.)/i.test(file) ||
      /(?:^|\/)[^/]+\.env$/i.test(file)

    return isEnvironmentFile && file !== ".env.example"
  })

if (disallowedEnvironmentFiles.length > 0) {
  console.error(
    "Tracked environment files are not allowed; only the root .env.example may be tracked:",
  )

  for (const file of disallowedEnvironmentFiles) {
    console.error(`  ${file}`)
  }

  process.exitCode = 1
} else {
  console.log("No tracked environment files other than .env.example.")
}
