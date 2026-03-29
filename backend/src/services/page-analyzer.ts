// ─── Page Analyzer ───
// Uses Claude Vision to analyze form screenshots and extract field information.

import Anthropic from "@anthropic-ai/sdk";
import { config } from "../config.ts";
import type { FormFieldAction, UserProfile } from "../../../shared/types/index.ts";

const SENSITIVE_PATTERNS = [
  "sin",
  "ssn",
  "social insurance",
  "social security",
  "bank account",
  "account number",
  "routing number",
  "transit number",
  "institution number",
  "password",
  "pin",
  "credit card",
  "card number",
  "cvv",
  "cvc",
  "secret",
];

const ANALYSIS_SYSTEM_PROMPT = `You are a form-analysis assistant for ClaimPilot.

You receive a screenshot of a web page containing a government benefit application form and a JSON object representing the user's profile.

Your job:
1. Identify every visible form field on the page (text inputs, selects, radio buttons, checkboxes, textareas, date pickers, etc.).
2. For each field, determine:
   - "selector": The best Playwright selector to target it. Prefer aria-label selectors (e.g. [aria-label="First name"]), then label-based (label:has-text("First name") >> input), then CSS selectors with id/name attributes. NEVER use generic selectors like "input" alone.
   - "label": The human-readable label of the field as shown on the page.
   - "action": One of "fill", "sensitive", "ask", "skip":
     * "fill" — the value can be determined from the user profile
     * "sensitive" — the field asks for sensitive information (SIN, SSN, bank details, passwords, PINs, credit card numbers). NEVER attempt to fill these.
     * "ask" — the field requires information not present in the user profile. The agent must ask the user.
     * "skip" — the field is optional and the user profile has no relevant data
   - "value": The string value to fill (only for action "fill"), or null.
   - "question": A concise question to ask the user (only for action "ask"), or null.

Sensitive field detection rules:
- Any field whose label contains: SIN, SSN, Social Insurance Number, Social Security Number, bank account, account number, routing number, transit number, institution number, password, PIN, credit card, card number, CVV, CVC, or "secret" MUST have action "sensitive".
- When in doubt about sensitivity, mark as "sensitive".

Return ONLY a JSON array of objects. No markdown fences, no commentary.

Example output:
[
  { "selector": "[aria-label=\\"First name\\"]", "label": "First name", "action": "fill", "value": "Jane", "question": null },
  { "selector": "#sin-input", "label": "Social Insurance Number", "action": "sensitive", "value": null, "question": null },
  { "selector": "label:has-text(\\"Date of birth\\") >> input", "label": "Date of birth", "action": "ask", "value": null, "question": "What is your date of birth? (YYYY-MM-DD)" },
  { "selector": "#middle-name", "label": "Middle name (optional)", "action": "skip", "value": null, "question": null }
]`;

const NAVIGATION_SYSTEM_PROMPT = `You are a page-navigation assistant for ClaimPilot.

You receive a screenshot of a web page. Determine if there is a "Next", "Continue", "Proceed", "Submit", or similar navigation button visible on the page.

Respond with ONLY a JSON object:
{
  "hasNextButton": true/false,
  "isSubmitPage": true/false,
  "selector": "<Playwright selector for the button>" or null,
  "buttonText": "<visible text on the button>" or null
}

Rules:
- "isSubmitPage" is true if this looks like a final review/confirmation page with a Submit/Apply/Confirm button.
- "hasNextButton" is true if there is a Next/Continue/Proceed button (NOT a Submit/Apply/Confirm button).
- If both exist, prefer identifying the primary action button.
- If neither exists, set both to false and selector to null.

Return ONLY the JSON object. No markdown, no commentary.`;

// ── Public API ──────────────────────────────────────────────────────────────

/**
 * Analyze a page screenshot and return structured form field actions.
 */
export async function analyzeFormFields(
  screenshotBase64: string,
  profile: UserProfile,
): Promise<FormFieldAction[]> {
  const client = new Anthropic({ apiKey: config.anthropicApiKey });

  const profileSummary = buildProfileSummary(profile);

  const response = await client.messages.create({
    model: "claude-sonnet-4-20250514",
    max_tokens: 4096,
    system: ANALYSIS_SYSTEM_PROMPT,
    messages: [
      {
        role: "user",
        content: [
          {
            type: "image",
            source: {
              type: "base64",
              media_type: "image/png",
              data: screenshotBase64,
            },
          },
          {
            type: "text",
            text: `User profile:\n${profileSummary}\n\nAnalyze all form fields visible in this screenshot and return the JSON array.`,
          },
        ],
      },
    ],
  });

  const text = response.content
    .filter((block): block is Anthropic.TextBlock => block.type === "text")
    .map((block) => block.text)
    .join("");

  let fields: FormFieldAction[];
  try {
    fields = JSON.parse(text);
  } catch {
    throw new Error(`Failed to parse form field analysis from Claude: ${text.slice(0, 200)}`);
  }

  if (!Array.isArray(fields)) {
    throw new Error("Form field analysis did not return an array");
  }

  // Post-process: enforce sensitivity rules regardless of what Claude returned
  return fields.map(enforceSensitivityRules);
}

/**
 * Detect navigation buttons (Next/Continue/Submit) on the page.
 */
export async function detectNavigation(
  screenshotBase64: string,
): Promise<{
  hasNextButton: boolean;
  isSubmitPage: boolean;
  selector: string | null;
  buttonText: string | null;
}> {
  const client = new Anthropic({ apiKey: config.anthropicApiKey });

  const response = await client.messages.create({
    model: "claude-sonnet-4-20250514",
    max_tokens: 512,
    system: NAVIGATION_SYSTEM_PROMPT,
    messages: [
      {
        role: "user",
        content: [
          {
            type: "image",
            source: {
              type: "base64",
              media_type: "image/png",
              data: screenshotBase64,
            },
          },
          {
            type: "text",
            text: "Identify any navigation or submission buttons on this page.",
          },
        ],
      },
    ],
  });

  const text = response.content
    .filter((block): block is Anthropic.TextBlock => block.type === "text")
    .map((block) => block.text)
    .join("");

  try {
    return JSON.parse(text);
  } catch {
    // Default to no navigation if parsing fails
    return { hasNextButton: false, isSubmitPage: false, selector: null, buttonText: null };
  }
}

// ── Internals ───────────────────────────────────────────────────────────────

/**
 * Build a human-readable summary of the user profile for Claude to match
 * against form fields. Deliberately excludes any sensitive data.
 */
function buildProfileSummary(profile: UserProfile): string {
  const lines: string[] = [];

  lines.push(`Province/State: ${profile.location.province}`);
  lines.push(`Postal Code: ${profile.location.postalCode}`);
  lines.push(`Country: ${profile.location.country}`);

  lines.push(`Employment Status: ${profile.employment.status}`);
  if (profile.employment.details) {
    lines.push(`Employment Details: ${profile.employment.details}`);
  }

  lines.push(`Income Range: ${profile.income.range}`);
  if (profile.income.approximate !== undefined) {
    lines.push(`Approximate Income: ${profile.income.approximate}`);
  }

  lines.push(`Residency Status: ${profile.residency.status}`);
  if (profile.residency.details) {
    lines.push(`Residency Details: ${profile.residency.details}`);
  }

  lines.push(`Household Members:`);
  for (const member of profile.household.members) {
    const name = member.name ? ` (${member.name})` : "";
    lines.push(`  - ${member.relationship}${name}, age ${member.age}`);
  }

  return lines.join("\n");
}

/**
 * Enforce sensitivity rules as a safety net. Even if Claude misses a sensitive
 * field, this catches it based on label pattern matching.
 */
function enforceSensitivityRules(field: FormFieldAction): FormFieldAction {
  const labelLower = field.label.toLowerCase();

  for (const pattern of SENSITIVE_PATTERNS) {
    if (labelLower.includes(pattern)) {
      return {
        ...field,
        action: "sensitive",
        value: null,
        question: null,
      };
    }
  }

  return field;
}
