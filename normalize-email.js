// =============================================================================
// n8n Code Node: "Normalize Email"
// Mode: Run Once for All Items
// Language: JavaScript
//
// Purpose: Normalize raw Gmail message into clean, deterministic structure.
// Does NOT classify, extract ITN/VIN/date, or decide if email should be processed.
// =============================================================================

// ---------------------------------------------------------------------------
// Helper: Strip HTML tags, returning plain text
// ---------------------------------------------------------------------------
function stripHtml(html) {
  if (typeof html !== "string") return "";
  // Remove <style> and <script> blocks entirely
  let text = html.replace(/<style[\s\S]*?<\/style>/gi, "");
  text = text.replace(/<script[\s\S]*?<\/script>/gi, "");
  // Replace <br>, <br/>, <br />, </p>, </div>, </tr>, </li> with newlines
  text = text.replace(/<br\s*\/?>/gi, "\n");
  text = text.replace(/<\/(?:p|div|tr|li|h[1-6])>/gi, "\n");
  // Remove all remaining HTML tags
  text = text.replace(/<[^>]*>/g, "");
  return text;
}

// ---------------------------------------------------------------------------
// Helper: Decode common HTML entities
// ---------------------------------------------------------------------------
function decodeHtmlEntities(text) {
  if (typeof text !== "string") return "";
  return text
    .replace(/&nbsp;/gi, " ")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/&apos;/gi, "'")
    .replace(/&#x27;/gi, "'")
    .replace(/&#(\d+);/g, (_, code) => String.fromCharCode(Number(code)));
}

// ---------------------------------------------------------------------------
// Helper: Normalize whitespace
// - collapse repeated spaces/tabs on same line
// - preserve meaningful line breaks
// - collapse 3+ consecutive empty lines into 2
// ---------------------------------------------------------------------------
function normalizeWhitespace(text) {
  if (typeof text !== "string") return "";
  // Replace tabs with spaces, then collapse horizontal whitespace (not newlines)
  let result = text.replace(/\t/g, " ");
  result = result.replace(/[^\S\n]+/g, " ");
  // Trim each line
  result = result
    .split("\n")
    .map((line) => line.trim())
    .join("\n");
  // Collapse 3+ consecutive newlines into 2 (preserving one blank line)
  result = result.replace(/\n{3,}/g, "\n\n");
  return result.trim();
}

// ---------------------------------------------------------------------------
// Helper: Safely convert any value to a clean plain-text string.
// This is critical for the "from" field which sometimes arrives as an object,
// causing [object Object] to appear in Google Sheets.
// ---------------------------------------------------------------------------
function safeString(value) {
  if (value === null || value === undefined) return "";
  if (typeof value === "string") return value.trim();
  if (typeof value === "number" || typeof value === "boolean") {
    return String(value);
  }

  // Handle objects — extract useful properties in priority order
  if (typeof value === "object") {
    // If it's an array, recursively convert each element and join
    if (Array.isArray(value)) {
      return value.map(safeString).filter(Boolean).join(", ");
    }

    // Try common email-object shapes:
    // { text: "Name <email>" }
    if (typeof value.text === "string" && value.text.trim()) {
      return value.text.trim();
    }

    // { name: "Name", address: "email@example.com" }
    if (value.name && value.address) {
      return `${value.name} <${value.address}>`.trim();
    }

    // { value: "..." } or { value: [{...}] }
    if (value.value !== undefined && value.value !== null) {
      return safeString(value.value);
    }

    // { address: "email@example.com" }
    if (typeof value.address === "string" && value.address.trim()) {
      return value.address.trim();
    }

    // { email: "email@example.com" }
    if (typeof value.email === "string" && value.email.trim()) {
      return value.email.trim();
    }

    // { name: "Some Name" } without address
    if (typeof value.name === "string" && value.name.trim()) {
      return value.name.trim();
    }

    // Last resort: JSON.stringify so we never get [object Object]
    try {
      return JSON.stringify(value);
    } catch {
      return "";
    }
  }

  return String(value);
}

// ---------------------------------------------------------------------------
// Helper: Extract a header value from headers which may be:
// - an object with lowercase keys (e.g. { subject: "...", from: "..." })
// - an array of { name, value } objects
// - undefined/null
// ---------------------------------------------------------------------------
function getHeader(headers, name) {
  if (!headers) return "";
  const lowerName = name.toLowerCase();

  // Case 1: headers is a plain object with keys
  if (!Array.isArray(headers) && typeof headers === "object") {
    // Try exact match first, then case-insensitive search
    if (headers[lowerName] !== undefined) return safeString(headers[lowerName]);
    if (headers[name] !== undefined) return safeString(headers[name]);
    for (const key of Object.keys(headers)) {
      if (key.toLowerCase() === lowerName) return safeString(headers[key]);
    }
    return "";
  }

  // Case 2: headers is an array of { name, value } objects
  if (Array.isArray(headers)) {
    for (const h of headers) {
      if (h && typeof h.name === "string" && h.name.toLowerCase() === lowerName) {
        return safeString(h.value);
      }
    }
    return "";
  }

  return "";
}

// ---------------------------------------------------------------------------
// Helper: Clean text through full pipeline (strip HTML, decode entities, normalize)
// ---------------------------------------------------------------------------
function cleanText(value) {
  if (!value) return "";
  let text = safeString(value);
  text = stripHtml(text);
  text = decodeHtmlEntities(text);
  text = normalizeWhitespace(text);
  return text;
}

// ---------------------------------------------------------------------------
// Main processing
// ---------------------------------------------------------------------------
const results = [];

for (const item of $input.all()) {
  const j = item.json;

  // --- Extract subject ---
  let subject = safeString(j.subject) ||
    getHeader(j.headers, "subject") ||
    getHeader(j.headers, "Subject") ||
    "";
  subject = decodeHtmlEntities(subject).trim();

  // --- Extract from (always clean plain text, never [object Object]) ---
  let from = safeString(j.from) ||
    getHeader(j.headers, "from") ||
    getHeader(j.headers, "From") ||
    "";
  from = decodeHtmlEntities(from).trim();

  // fromText is the same as from — guaranteed clean string
  const fromText = from;

  // --- Extract email_message_id from the Gmail message id ---
  const email_message_id = safeString(j.id) || "";

  // --- Build normalizedText from all useful text sources (priority order) ---
  const textParts = [];

  if (subject) textParts.push(subject);
  if (from) textParts.push(from);

  // snippet
  const snippet = cleanText(j.snippet);
  if (snippet) textParts.push(snippet);

  // textPlain
  const textPlain = cleanText(j.textPlain);
  if (textPlain) textParts.push(textPlain);

  // body
  const body = cleanText(j.body);
  if (body) textParts.push(body);

  // html (top-level)
  const htmlText = cleanText(j.html);
  if (htmlText) textParts.push(htmlText);

  // textHtml
  const textHtmlText = cleanText(j.textHtml);
  if (textHtmlText) textParts.push(textHtmlText);

  // debugTextPreview from upstream (if present)
  const upstreamDebug = cleanText(j.debugTextPreview);
  if (upstreamDebug) textParts.push(upstreamDebug);

  const normalizedText = textParts.join("\n\n");

  // debugTextPreview: first 3000 characters of normalizedText
  const debugTextPreview = normalizedText.substring(0, 3000);

  // --- Build output item: preserve original fields, add normalized fields ---
  results.push({
    json: {
      ...j,
      subject,
      from,
      fromText,
      email_message_id,
      normalizedText,
      debugTextPreview,
    },
  });
}

return results;
