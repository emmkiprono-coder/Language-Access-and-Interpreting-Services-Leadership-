// Parse attendee lists pasted from Microsoft Outlook / Teams into {name, email} pairs.
//
// Handles the formats Microsoft actually produces:
//  1. "Doe, John <john.doe@org.com>; Smith, Jane <jane.smith@org.com>"   (Outlook To: line)
//  2. "John Doe <john@org.com>, Jane Smith <jane@org.com>"               (some clients)
//  3. "john.doe@org.com; jane.smith@org.com"                             (plain emails)
//  4. "John Doe, Jane Smith, Hector Almeida"                             (plain full names)
//  5. "Doe, John; Smith, Jane"                                           (Last, First pairs)
//  6. Newline-separated variants of all the above (Teams participant panel copy)
//
// Rules:
//  - Semicolons and newlines are hard separators (Outlook standard).
//  - Commas are separators ONLY when tokens are not in "Last, First" form.
//  - "Last, First" is flipped to "First Last".
//  - Emails in <angle brackets> or bare are extracted; display name wins for the name field.

const EMAIL_RE = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i;

export function parseAttendees(raw) {
  if (!raw || typeof raw !== "string") return [];
  const text = raw.trim();
  if (!text) return [];

  // Hard separators first: semicolons and newlines.
  let tokens = text.split(/[;\n]+/).map((t) => t.trim()).filter(Boolean);

  // If no hard separators produced multiple tokens, decide how to treat commas.
  if (tokens.length === 1 && text.includes(",")) {
    const parts = text.split(",").map((t) => t.trim()).filter(Boolean);
    const anyEmail = parts.some((p) => EMAIL_RE.test(p));
    const allMultiWord = parts.every((p) => p.replace(EMAIL_RE, "").trim().split(/\s+/).filter(Boolean).length >= 2);

    if (anyEmail || allMultiWord) {
      // "John Doe <a@b.c>, Jane Smith" or "John Doe, Jane Smith" — commas are separators.
      tokens = parts;
    } else if (parts.length % 2 === 0 && parts.every((p) => !p.includes(" "))) {
      // "Doe, John, Smith, Jane" — pair up as Last, First.
      tokens = [];
      for (let i = 0; i < parts.length; i += 2) tokens.push(`${parts[i]}, ${parts[i + 1]}`);
    } else {
      tokens = parts; // best effort
    }
  }

  const seen = new Set();
  const out = [];

  for (const token of tokens) {
    const parsed = parseOne(token);
    if (!parsed) continue;
    const key = (parsed.email || parsed.name).toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(parsed);
  }
  return out.slice(0, 60);
}

function parseOne(token) {
  let t = token.trim().replace(/"/g, "");
  if (!t) return null;

  // Extract email: <a@b.c> form or bare.
  let email = null;
  const angled = t.match(/<([^<>]+)>/);
  if (angled && EMAIL_RE.test(angled[1])) {
    email = angled[1].trim().toLowerCase();
    t = t.replace(angled[0], "").trim();
  } else {
    const bare = t.match(EMAIL_RE);
    if (bare) {
      email = bare[0].toLowerCase();
      t = t.replace(bare[0], "").trim();
    }
  }

  // Remainder is the display name. Strip Teams suffixes and stray punctuation.
  let name = t
    .replace(/\((guest|external|organizer|presenter|attendee|optional)\)/gi, "")
    .replace(/[<>()]/g, "")
    .replace(/^[\s,]+|[\s,]+$/g, "")
    .trim();

  // Flip "Last, First" (single internal comma, both sides non-empty).
  if (name.includes(",")) {
    const [last, first] = name.split(",").map((s) => s.trim());
    if (last && first && !first.includes(",")) name = `${first} ${last}`;
  }

  // Derive a name from the email if none present: john.doe@x -> John Doe
  if (!name && email) {
    name = email.split("@")[0].split(/[._-]+/)
      .map((s) => s.charAt(0).toUpperCase() + s.slice(1)).join(" ");
  }
  // Reject tokens with no letters or digits (pure punctuation garbage).
  if (!email && !/[a-z0-9]/i.test(name)) return null;
  if (!name && !email) return null;
  return { name: name || email, email };
}
