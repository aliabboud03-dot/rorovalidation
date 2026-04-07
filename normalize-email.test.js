// =============================================================================
// Mini Test Harness for normalize-email.js
// Run with: node normalize-email.test.js
//
// This file is NOT part of the n8n Code node.
// It simulates the n8n environment and tests the normalize logic.
// =============================================================================

// ---------------------------------------------------------------------------
// Copy all helper functions from normalize-email.js so we can test them
// ---------------------------------------------------------------------------

function stripHtml(html) {
  if (typeof html !== "string") return "";
  let text = html.replace(/<style[\s\S]*?<\/style>/gi, "");
  text = text.replace(/<script[\s\S]*?<\/script>/gi, "");
  text = text.replace(/<br\s*\/?>/gi, "\n");
  text = text.replace(/<\/(?:p|div|tr|li|h[1-6])>/gi, "\n");
  text = text.replace(/<[^>]*>/g, "");
  return text;
}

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

function normalizeWhitespace(text) {
  if (typeof text !== "string") return "";
  let result = text.replace(/\t/g, " ");
  result = result.replace(/[^\S\n]+/g, " ");
  result = result
    .split("\n")
    .map((line) => line.trim())
    .join("\n");
  result = result.replace(/\n{3,}/g, "\n\n");
  return result.trim();
}

function safeString(value) {
  if (value === null || value === undefined) return "";
  if (typeof value === "string") return value.trim();
  if (typeof value === "number" || typeof value === "boolean") return String(value);
  if (typeof value === "object") {
    if (Array.isArray(value)) return value.map(safeString).filter(Boolean).join(", ");
    if (typeof value.text === "string" && value.text.trim()) return value.text.trim();
    if (value.name && value.address) return `${value.name} <${value.address}>`.trim();
    if (value.value !== undefined && value.value !== null) return safeString(value.value);
    if (typeof value.address === "string" && value.address.trim()) return value.address.trim();
    if (typeof value.email === "string" && value.email.trim()) return value.email.trim();
    if (typeof value.name === "string" && value.name.trim()) return value.name.trim();
    try { return JSON.stringify(value); } catch { return ""; }
  }
  return String(value);
}

function getHeader(headers, name) {
  if (!headers) return "";
  const lowerName = name.toLowerCase();
  if (!Array.isArray(headers) && typeof headers === "object") {
    if (headers[lowerName] !== undefined) return safeString(headers[lowerName]);
    if (headers[name] !== undefined) return safeString(headers[name]);
    for (const key of Object.keys(headers)) {
      if (key.toLowerCase() === lowerName) return safeString(headers[key]);
    }
    return "";
  }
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

function cleanText(value) {
  if (!value) return "";
  let text = safeString(value);
  text = stripHtml(text);
  text = decodeHtmlEntities(text);
  text = normalizeWhitespace(text);
  return text;
}

// ---------------------------------------------------------------------------
// Simulate n8n's $input.all() and process items
// ---------------------------------------------------------------------------
function processItems(inputItems) {
  const results = [];
  for (const item of inputItems) {
    const j = item.json;
    let subject = safeString(j.subject) ||
      getHeader(j.headers, "subject") || getHeader(j.headers, "Subject") || "";
    subject = decodeHtmlEntities(subject).trim();

    let from = safeString(j.from) ||
      getHeader(j.headers, "from") || getHeader(j.headers, "From") || "";
    from = decodeHtmlEntities(from).trim();

    const fromText = from;
    const email_message_id = safeString(j.id) || "";

    const textParts = [];
    if (subject) textParts.push(subject);
    if (from) textParts.push(from);

    const snippet = cleanText(j.snippet);
    if (snippet) textParts.push(snippet);
    const textPlain = cleanText(j.textPlain);
    if (textPlain) textParts.push(textPlain);
    const body = cleanText(j.body);
    if (body) textParts.push(body);
    const htmlText = cleanText(j.html);
    if (htmlText) textParts.push(htmlText);
    const textHtmlText = cleanText(j.textHtml);
    if (textHtmlText) textParts.push(textHtmlText);
    const upstreamDebug = cleanText(j.debugTextPreview);
    if (upstreamDebug) textParts.push(upstreamDebug);

    const normalizedText = textParts.join("\n\n");
    const debugTextPreview = normalizedText.substring(0, 3000);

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
}

// ---------------------------------------------------------------------------
// Test runner
// ---------------------------------------------------------------------------
let passed = 0;
let failed = 0;

function assert(condition, testName) {
  if (condition) {
    console.log(`  PASS: ${testName}`);
    passed++;
  } else {
    console.log(`  FAIL: ${testName}`);
    failed++;
  }
}

function assertEqual(actual, expected, testName) {
  if (actual === expected) {
    console.log(`  PASS: ${testName}`);
    passed++;
  } else {
    console.log(`  FAIL: ${testName}`);
    console.log(`    Expected: ${JSON.stringify(expected)}`);
    console.log(`    Actual:   ${JSON.stringify(actual)}`);
    failed++;
  }
}

// ---------------------------------------------------------------------------
// Test 1: Normal string fields
// ---------------------------------------------------------------------------
console.log("\nTest 1: Normal string fields");
{
  const items = [{
    json: {
      id: "msg123",
      subject: "Fw: CAT=GEN; ITN=X20260316343979; ACTION=ADD",
      from: "RM Shipping <rmshipping.customs@gmail.com>",
      snippet: "Some snippet text",
      textPlain: "Hello, this is the email body.",
    },
  }];
  const result = processItems(items);
  assertEqual(result.length, 1, "returns one item");
  assertEqual(result[0].json.subject, "Fw: CAT=GEN; ITN=X20260316343979; ACTION=ADD", "subject is clean string");
  assertEqual(result[0].json.from, "RM Shipping <rmshipping.customs@gmail.com>", "from is clean string");
  assertEqual(result[0].json.fromText, "RM Shipping <rmshipping.customs@gmail.com>", "fromText matches from");
  assertEqual(result[0].json.email_message_id, "msg123", "email_message_id from id");
  assert(typeof result[0].json.normalizedText === "string", "normalizedText is string");
  assert(result[0].json.normalizedText.includes("Hello, this is the email body"), "normalizedText contains body");
  assert(result[0].json.normalizedText.includes("Some snippet text"), "normalizedText contains snippet");
}

// ---------------------------------------------------------------------------
// Test 2: from is an object (the [object Object] bug)
// ---------------------------------------------------------------------------
console.log("\nTest 2: from as object (prevents [object Object])");
{
  const items = [{
    json: {
      id: "msg456",
      subject: "Test",
      from: { name: "Ali Abboud", address: "ali@example.com" },
    },
  }];
  const result = processItems(items);
  assertEqual(result[0].json.from, "Ali Abboud <ali@example.com>", "from object with name+address");
  assert(!result[0].json.from.includes("[object Object]"), "no [object Object] in from");
  assert(!result[0].json.fromText.includes("[object Object]"), "no [object Object] in fromText");
}

// ---------------------------------------------------------------------------
// Test 3: from is an object with .text property
// ---------------------------------------------------------------------------
console.log("\nTest 3: from as object with .text");
{
  const items = [{
    json: {
      id: "msg789",
      subject: "Test",
      from: { text: "Jane Doe <jane@example.com>" },
    },
  }];
  const result = processItems(items);
  assertEqual(result[0].json.from, "Jane Doe <jane@example.com>", "from.text extracted");
}

// ---------------------------------------------------------------------------
// Test 4: from is an object with .value (array of objects)
// ---------------------------------------------------------------------------
console.log("\nTest 4: from as object with .value array");
{
  const items = [{
    json: {
      id: "msg101",
      subject: "Test",
      from: { value: [{ name: "Bob", address: "bob@test.com" }] },
    },
  }];
  const result = processItems(items);
  assertEqual(result[0].json.from, "Bob <bob@test.com>", "from.value[0] extracted");
}

// ---------------------------------------------------------------------------
// Test 5: from is an object with only .email
// ---------------------------------------------------------------------------
console.log("\nTest 5: from as object with .email only");
{
  const items = [{
    json: {
      id: "msg102",
      subject: "Test",
      from: { email: "solo@test.com" },
    },
  }];
  const result = processItems(items);
  assertEqual(result[0].json.from, "solo@test.com", "from.email extracted");
}

// ---------------------------------------------------------------------------
// Test 6: from is a weird object — JSON fallback
// ---------------------------------------------------------------------------
console.log("\nTest 6: from as unrecognized object (JSON fallback)");
{
  const items = [{
    json: {
      id: "msg103",
      subject: "Test",
      from: { foo: "bar", baz: 42 },
    },
  }];
  const result = processItems(items);
  assert(!result[0].json.from.includes("[object Object]"), "no [object Object] in fallback");
  assert(result[0].json.from.includes("bar"), "JSON fallback contains object data");
}

// ---------------------------------------------------------------------------
// Test 7: Headers as object
// ---------------------------------------------------------------------------
console.log("\nTest 7: Headers as object (lowercase keys)");
{
  const items = [{
    json: {
      id: "msg200",
      headers: {
        subject: "From Headers",
        from: "headers@test.com",
      },
    },
  }];
  const result = processItems(items);
  assertEqual(result[0].json.subject, "From Headers", "subject from headers object");
  assertEqual(result[0].json.from, "headers@test.com", "from from headers object");
}

// ---------------------------------------------------------------------------
// Test 8: Headers as array
// ---------------------------------------------------------------------------
console.log("\nTest 8: Headers as array of {name, value}");
{
  const items = [{
    json: {
      id: "msg201",
      headers: [
        { name: "Subject", value: "Array Subject" },
        { name: "From", value: "array@test.com" },
      ],
    },
  }];
  const result = processItems(items);
  assertEqual(result[0].json.subject, "Array Subject", "subject from headers array");
  assertEqual(result[0].json.from, "array@test.com", "from from headers array");
}

// ---------------------------------------------------------------------------
// Test 9: HTML stripping and entity decoding
// ---------------------------------------------------------------------------
console.log("\nTest 9: HTML stripping and entity decoding");
{
  const items = [{
    json: {
      id: "msg300",
      subject: "Test",
      from: "test@test.com",
      textHtml: "<p>Hello &amp; welcome!</p><br><div>Line&nbsp;two &lt;here&gt;</div>",
    },
  }];
  const result = processItems(items);
  assert(result[0].json.normalizedText.includes("Hello & welcome!"), "decoded &amp;");
  assert(result[0].json.normalizedText.includes("Line two <here>"), "decoded &nbsp; &lt; &gt;");
  assert(!result[0].json.normalizedText.includes("<p>"), "HTML tags stripped");
}

// ---------------------------------------------------------------------------
// Test 10: Whitespace normalization
// ---------------------------------------------------------------------------
console.log("\nTest 10: Whitespace normalization");
{
  const items = [{
    json: {
      id: "msg400",
      subject: "Test",
      from: "test@test.com",
      textPlain: "Line one\n\n\n\n\nLine two\n\n\n\n\n\nLine three   extra   spaces\there",
    },
  }];
  const result = processItems(items);
  // 5+ newlines collapsed to 2
  assert(!result[0].json.normalizedText.includes("\n\n\n"), "3+ newlines collapsed");
  assert(result[0].json.normalizedText.includes("extra spaces"), "multiple spaces collapsed");
}

// ---------------------------------------------------------------------------
// Test 11: Missing fields — should not crash
// ---------------------------------------------------------------------------
console.log("\nTest 11: Missing fields (graceful handling)");
{
  const items = [{ json: {} }];
  const result = processItems(items);
  assertEqual(result.length, 1, "returns one item");
  assertEqual(result[0].json.subject, "", "subject defaults to empty string");
  assertEqual(result[0].json.from, "", "from defaults to empty string");
  assertEqual(result[0].json.fromText, "", "fromText defaults to empty string");
  assertEqual(result[0].json.email_message_id, "", "email_message_id defaults to empty string");
  assertEqual(result[0].json.normalizedText, "", "normalizedText defaults to empty string");
  assertEqual(result[0].json.debugTextPreview, "", "debugTextPreview defaults to empty string");
}

// ---------------------------------------------------------------------------
// Test 12: Original fields preserved via ...j
// ---------------------------------------------------------------------------
console.log("\nTest 12: Original fields preserved");
{
  const items = [{
    json: {
      id: "msg500",
      subject: "Keep me",
      from: "keep@test.com",
      customField: "I should survive",
      threadId: "thread123",
    },
  }];
  const result = processItems(items);
  assertEqual(result[0].json.customField, "I should survive", "custom field preserved");
  assertEqual(result[0].json.threadId, "thread123", "threadId preserved");
}

// ---------------------------------------------------------------------------
// Test 13: debugTextPreview is capped at 3000 chars
// ---------------------------------------------------------------------------
console.log("\nTest 13: debugTextPreview capped at 3000 chars");
{
  const longBody = "A".repeat(5000);
  const items = [{
    json: {
      id: "msg600",
      subject: "Test",
      from: "test@test.com",
      textPlain: longBody,
    },
  }];
  const result = processItems(items);
  assert(result[0].json.debugTextPreview.length <= 3000, "debugTextPreview <= 3000 chars");
  assert(result[0].json.normalizedText.length > 3000, "normalizedText is full length");
}

// ---------------------------------------------------------------------------
// Test 14: Multiple items processed
// ---------------------------------------------------------------------------
console.log("\nTest 14: Multiple items");
{
  const items = [
    { json: { id: "a", subject: "First", from: "one@test.com" } },
    { json: { id: "b", subject: "Second", from: "two@test.com" } },
  ];
  const result = processItems(items);
  assertEqual(result.length, 2, "two items returned");
  assertEqual(result[0].json.email_message_id, "a", "first item id");
  assertEqual(result[1].json.email_message_id, "b", "second item id");
}

// ---------------------------------------------------------------------------
// Test 15: from as header object value (object inside headers)
// ---------------------------------------------------------------------------
console.log("\nTest 15: from in headers is an object");
{
  const items = [{
    json: {
      id: "msg700",
      headers: {
        subject: "Test",
        from: { name: "Header Obj", address: "hobj@test.com" },
      },
    },
  }];
  const result = processItems(items);
  assertEqual(result[0].json.from, "Header Obj <hobj@test.com>", "from object in headers handled");
  assert(!result[0].json.from.includes("[object Object]"), "no [object Object]");
}

// ---------------------------------------------------------------------------
// Summary
// ---------------------------------------------------------------------------
console.log(`\n${"=".repeat(60)}`);
console.log(`Results: ${passed} passed, ${failed} failed, ${passed + failed} total`);
console.log(`${"=".repeat(60)}`);
if (failed > 0) {
  process.exit(1);
}
