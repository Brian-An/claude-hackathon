// ─── Form Filler Service ───
// Phase 4: Launches a browser, analyzes form pages with Claude Vision,
// auto-fills safe fields, and streams screenshots back to the client.

import { chromium, type Browser, type BrowserContext, type Page } from "playwright";
import type { FormFieldAction, UserProfile, WSEvent } from "../../../shared/types/index.ts";
import { analyzeFormFields, detectNavigation } from "./page-analyzer.ts";

// ── Constants ───────────────────────────────────────────────────────────────

const PAGE_LOAD_TIMEOUT = 30_000;
const FIELD_ACTION_TIMEOUT = 5_000;
const NAVIGATION_WAIT = 3_000;
const MAX_PAGES = 20; // Safety limit to prevent infinite loops on multi-page forms
const SCREENSHOT_OPTS = { type: "png" as const, fullPage: false };

// ── Types ───────────────────────────────────────────────────────────────────

type Broadcast = (event: WSEvent) => void;

export interface FormFillerCallbacks {
  /** Send a WSEvent to the connected client. */
  broadcast: Broadcast;
  /** Wait for the user to provide a value for a field the agent cannot fill. */
  waitForUserInput: (field: FormFieldAction) => Promise<string>;
  /** Wait for the user to approve final submission. Returns true if approved. */
  waitForSubmitApproval: () => Promise<boolean>;
}

export interface FormFillerResult {
  status: "completed" | "cancelled" | "error";
  pagesProcessed: number;
  fieldsProcessed: number;
  message?: string;
}

// ── Main Entry Point ────────────────────────────────────────────────────────

/**
 * Launch a headful browser, navigate to the application URL, and drive the
 * form-filling process. Streams screenshots and field status back via the
 * broadcast callback.
 *
 * SECURITY: Never auto-submits. Never fills sensitive fields. Never logs
 * sensitive values.
 */
export async function fillApplicationForm(
  benefitId: string,
  applicationUrl: string,
  profile: UserProfile,
  callbacks: FormFillerCallbacks,
): Promise<FormFillerResult> {
  let browser: Browser | null = null;
  let pagesProcessed = 0;
  let fieldsProcessed = 0;

  try {
    // ── 1. Launch browser ─────────────────────────────────────────────────
    browser = await chromium.launch({
      headless: false,
      args: ["--disable-blink-features=AutomationControlled"],
    });

    const context = await browser.newContext({
      viewport: { width: 1280, height: 900 },
      locale: "en-CA",
    });

    const page = await context.newPage();

    await page.goto(applicationUrl, {
      waitUntil: "domcontentloaded",
      timeout: PAGE_LOAD_TIMEOUT,
    });

    // Wait for the page to settle (JS rendering, delayed elements)
    await page.waitForLoadState("networkidle").catch(() => {
      // networkidle can be flaky; continue anyway
    });

    // ── 2. Multi-page loop ────────────────────────────────────────────────
    for (let pageIndex = 0; pageIndex < MAX_PAGES; pageIndex++) {
      pagesProcessed++;

      // Take initial screenshot of the current page
      const screenshot = await takeScreenshot(page);
      const fields = await analyzeFormFields(screenshot, profile);

      // Broadcast the page analysis to the client
      callbacks.broadcast({
        type: "form_screenshot",
        payload: { benefitId, screenshot, fields },
      });

      // ── 3. Fill fields one by one ─────────────────────────────────────
      for (const field of fields) {
        const result = await processField(page, benefitId, field, callbacks);
        if (result === "filled") fieldsProcessed++;
      }

      // ── 4. Check for navigation ───────────────────────────────────────
      const postFillScreenshot = await takeScreenshot(page);
      const nav = await detectNavigation(postFillScreenshot);

      if (nav.isSubmitPage) {
        // Final review page — require explicit user approval
        callbacks.broadcast({
          type: "form_ready_for_approval",
          payload: { benefitId, screenshot: postFillScreenshot },
        });

        const approved = await callbacks.waitForSubmitApproval();
        if (!approved) {
          return {
            status: "cancelled",
            pagesProcessed,
            fieldsProcessed,
            message: "User declined to submit the application.",
          };
        }

        // User approved — click submit
        if (nav.selector) {
          await safeClick(page, nav.selector);
          await page.waitForLoadState("domcontentloaded").catch(() => {});

          // Take final confirmation screenshot
          const confirmationScreenshot = await takeScreenshot(page);
          callbacks.broadcast({
            type: "form_screenshot",
            payload: { benefitId, screenshot: confirmationScreenshot, fields: [] },
          });
        }

        return {
          status: "completed",
          pagesProcessed,
          fieldsProcessed,
          message: "Application submitted with user approval.",
        };
      }

      if (nav.hasNextButton && nav.selector) {
        // Click Next/Continue and wait for the new page to load
        await safeClick(page, nav.selector);
        await page.waitForLoadState("domcontentloaded").catch(() => {});
        await page.waitForTimeout(NAVIGATION_WAIT);
        continue;
      }

      // No navigation detected — we're done (single-page form or final page)
      // Check one more time if this is a submit page we missed
      const finalScreenshot = await takeScreenshot(page);
      callbacks.broadcast({
        type: "form_ready_for_approval",
        payload: { benefitId, screenshot: finalScreenshot },
      });

      const finalApproval = await callbacks.waitForSubmitApproval();
      if (!finalApproval) {
        return {
          status: "cancelled",
          pagesProcessed,
          fieldsProcessed,
          message: "User declined to submit. Browser left open for manual completion.",
        };
      }

      return {
        status: "completed",
        pagesProcessed,
        fieldsProcessed,
        message: "Form filling complete. User approved.",
      };
    }

    return {
      status: "error",
      pagesProcessed,
      fieldsProcessed,
      message: `Exceeded maximum page limit (${MAX_PAGES}). Stopping for safety.`,
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    callbacks.broadcast({
      type: "error",
      payload: { message: `Form filling failed: ${message}` },
    });
    return {
      status: "error",
      pagesProcessed,
      fieldsProcessed,
      message,
    };
  } finally {
    // NOTE: We intentionally do NOT close the browser here so the user can
    // continue interacting with the page for sensitive fields or review.
    // The caller (session manager) is responsible for cleanup via closeBrowser().
    if (browser) {
      // Store a reference so the caller can track and clean up later
      (browser as any).__claimpilot_managed = true;
    }
  }
}

/**
 * Fill a sensitive field with a value provided directly by the user through
 * the WebSocket. The value is used only to type into the browser field and
 * is NOT stored or logged.
 */
export async function fillSensitiveField(
  page: Page,
  selector: string,
  value: string,
): Promise<void> {
  try {
    await page.waitForSelector(selector, { timeout: FIELD_ACTION_TIMEOUT });
    await page.fill(selector, value);
  } catch {
    // Fallback: try clicking and typing character by character
    const el = page.locator(selector).first();
    await el.click();
    await el.pressSequentially(value, { delay: 50 });
  }
  // Value is intentionally NOT logged or stored beyond this function scope
}

/**
 * Gracefully close the browser associated with a form-filling session.
 */
export async function closeBrowser(browser: Browser): Promise<void> {
  try {
    await browser.close();
  } catch {
    // Browser may have already been closed by the user
  }
}

// ── Field Processing ────────────────────────────────────────────────────────

async function processField(
  page: Page,
  benefitId: string,
  field: FormFieldAction,
  callbacks: FormFillerCallbacks,
): Promise<"filled" | "skipped" | "sensitive" | "asked"> {
  switch (field.action) {
    case "fill": {
      if (field.value === null) return "skipped";

      try {
        await fillField(page, field.selector, field.value);
      } catch (err) {
        // If the primary selector fails, log and skip
        console.warn(
          `[form-filler] Failed to fill field "${field.label}" with selector "${field.selector}": ${err instanceof Error ? err.message : String(err)}`,
        );
        return "skipped";
      }

      // Take screenshot after filling this field
      const screenshot = await takeScreenshot(page);
      callbacks.broadcast({
        type: "form_field_filled",
        payload: { benefitId, field },
      });
      callbacks.broadcast({
        type: "form_screenshot",
        payload: { benefitId, screenshot, fields: [field] },
      });

      return "filled";
    }

    case "sensitive": {
      // NEVER fill sensitive fields automatically.
      // Notify the client so the user can enter the value directly.
      callbacks.broadcast({
        type: "form_needs_input",
        payload: { benefitId, field },
      });
      return "sensitive";
    }

    case "ask": {
      // Pause and ask the user for the needed information.
      callbacks.broadcast({
        type: "form_needs_input",
        payload: { benefitId, field },
      });

      const answer = await callbacks.waitForUserInput(field);

      try {
        await fillField(page, field.selector, answer);
      } catch (err) {
        console.warn(
          `[form-filler] Failed to fill asked field "${field.label}": ${err instanceof Error ? err.message : String(err)}`,
        );
        return "skipped";
      }

      const screenshot = await takeScreenshot(page);
      const filledField: FormFieldAction = { ...field, action: "fill", value: answer };
      callbacks.broadcast({
        type: "form_field_filled",
        payload: { benefitId, field: filledField },
      });
      callbacks.broadcast({
        type: "form_screenshot",
        payload: { benefitId, screenshot, fields: [filledField] },
      });

      return "asked";
    }

    case "skip":
    default:
      return "skipped";
  }
}

// ── Browser Helpers ─────────────────────────────────────────────────────────

/**
 * Fill a form field using Playwright. Tries `page.fill()` first, falls back
 * to clicking + sequential typing for non-standard inputs.
 */
async function fillField(page: Page, selector: string, value: string): Promise<void> {
  await page.waitForSelector(selector, { timeout: FIELD_ACTION_TIMEOUT });

  // Determine field type to choose the right filling strategy
  const tagName = await page.locator(selector).first().evaluate((el) => el.tagName.toLowerCase());
  const inputType = await page
    .locator(selector)
    .first()
    .evaluate((el) => (el as HTMLInputElement).type?.toLowerCase() ?? "");

  if (tagName === "select") {
    await page.selectOption(selector, { label: value }).catch(async () => {
      // Try by value if label match fails
      await page.selectOption(selector, value);
    });
    return;
  }

  if (inputType === "checkbox" || inputType === "radio") {
    const shouldCheck = ["true", "yes", "on", "1"].includes(value.toLowerCase());
    if (shouldCheck) {
      await page.check(selector);
    } else {
      await page.uncheck(selector);
    }
    return;
  }

  // Standard text-like input
  try {
    await page.fill(selector, value);
  } catch {
    // Fallback for fields that don't support fill() (e.g., date pickers)
    const el = page.locator(selector).first();
    await el.click();
    await el.fill("");
    await el.pressSequentially(value, { delay: 30 });
  }
}

/**
 * Safely click a button/link, handling potential overlays or intercepting elements.
 */
async function safeClick(page: Page, selector: string): Promise<void> {
  try {
    await page.click(selector, { timeout: FIELD_ACTION_TIMEOUT });
  } catch {
    // Fallback: try JavaScript click if the regular click is intercepted
    await page.locator(selector).first().evaluate((el) => (el as HTMLElement).click());
  }
}

/**
 * Take a screenshot and return it as a base64-encoded PNG string.
 */
async function takeScreenshot(page: Page): Promise<string> {
  const buffer = await page.screenshot(SCREENSHOT_OPTS);
  return buffer.toString("base64");
}
