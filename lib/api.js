// Shared API helpers: session resolution, JSON responses, structured logging, error wrapping.
import { getServerSession } from "next-auth";
import { authOptions } from "./auth";

export async function requireSession() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return { error: json({ error: "Unauthorized" }, 401), session: null };
  }
  return { error: null, session };
}

export function json(data, status = 200) {
  return Response.json(data, { status });
}

export function badRequest(message, details) {
  return json({ error: message, details: details ?? null }, 400);
}

export function serverError(context, err) {
  // Structured logging — no swallowed errors, no secrets.
  console.error(JSON.stringify({
    level: "error",
    context,
    message: err?.message ?? String(err),
    at: new Date().toISOString(),
  }));
  return json({ error: "Something went wrong. Please try again." }, 500);
}

// Wrap a handler so any throw becomes a clean 500 with a log line.
export function handler(context, fn) {
  return async (req, ctx) => {
    try {
      return await fn(req, ctx);
    } catch (err) {
      return serverError(context, err);
    }
  };
}

// Minimal, dependency-free input validation.
export function str(value, { min = 1, max = 5000, label = "field", required = true } = {}) {
  if (value == null || value === "") {
    if (required) throw new ValidationError(`${label} is required.`);
    return "";
  }
  if (typeof value !== "string") throw new ValidationError(`${label} must be text.`);
  const v = value.trim();
  if (required && v.length < min) throw new ValidationError(`${label} is too short.`);
  if (v.length > max) throw new ValidationError(`${label} is too long.`);
  return v;
}

export function oneOf(value, allowed, label = "value") {
  if (!allowed.includes(value)) throw new ValidationError(`Invalid ${label}.`);
  return value;
}

export class ValidationError extends Error {}
