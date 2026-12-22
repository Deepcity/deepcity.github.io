#!/usr/bin/env node

import fs from "node:fs/promises";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

function writeStdout(message = "") {
  process.stdout.write(`${message}\n`);
}

function writeStderr(message = "") {
  process.stderr.write(`${message}\n`);
}

export function evaluateResults(results) {
  if (!results || typeof results !== "object" || Array.isArray(results)) {
    return [["results", "invalid"]];
  }
  const entries = Object.entries(results);
  if (entries.length === 0) {
    return [["results", "empty"]];
  }
  return entries.filter(([, status]) => status !== "success");
}

async function main() {
  const resultsPath = process.argv[2];
  if (!resultsPath) {
    writeStderr("[ci-gate] usage: node scripts/ci-gate.mjs <results.json>");
    process.exitCode = 1;
    return;
  }

  const absPath = path.resolve(resultsPath);
  let raw;
  try {
    raw = await fs.readFile(absPath, "utf8");
  } catch (error) {
    writeStderr(
      `[ci-gate] results file not found or unreadable: ${absPath} (${error instanceof Error ? error.message : String(error)})`
    );
    process.exitCode = 1;
    return;
  }

  let results;
  try {
    results = JSON.parse(raw);
  } catch (error) {
    writeStderr(
      `[ci-gate] failed to parse JSON in ${absPath}: ${error instanceof Error ? error.message : String(error)}`
    );
    process.exitCode = 1;
    return;
  }

  if (results && typeof results === "object" && !Array.isArray(results)) {
    for (const [name, status] of Object.entries(results)) {
      writeStdout(`[ci-gate] ${name}: ${status}`);
    }
  }

  const failed = evaluateResults(results);
  if (failed.length > 0) {
    const summary = failed
      .map(([name, status]) => `${name}=${status}`)
      .join(", ");
    writeStderr(`[ci-gate] failed checks: ${summary}`);
    process.exitCode = 1;
    return;
  }

  writeStdout("[ci-gate] all checks passed");
}

const isDirectExecution =
  process.argv[1] &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isDirectExecution) {
  main().catch(error => {
    writeStderr(
      `[ci-gate] fatal: ${error instanceof Error ? error.message : String(error)}`
    );
    process.exitCode = 1;
  });
}
