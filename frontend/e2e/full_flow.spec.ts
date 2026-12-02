import { expect, test, type Page } from "@playwright/test";


function watch(page: Page) {
  const consoleErrors: string[] = [];
  const serverErrors: string[] = [];
  const unauthorized: string[] = [];
  // The browser logs every 401 as a console error. Those are checked precisely below (only the one signed-out
  // request in step 0 may return 401), so they are not double-counted here.
  page.on("console", (m) => { if (m.type() === "error" && !/status of 401/.test(m.text())) consoleErrors.push(m.text()); });
  page.on("pageerror", (e) => consoleErrors.push(`pageerror: ${e.message}`));
  page.on("response", (r) => {
    if (r.status() >= 500) serverErrors.push(`${r.status()} ${r.url()}`);
    if (r.status() === 401) unauthorized.push(new URL(r.url()).pathname);
  });
  return { consoleErrors, serverErrors, unauthorized };
}

/** A fresh lender workspace per run, created through the real sign-up page; returns the admin's credentials. */
async function signUp(page: Page): Promise<{ email: string; password: string }> {
  const tag = Date.now().toString(36);
  const cred = { email: `asha.${tag}@e2e.example`, password: "correct-horse-battery" };
  await page.goto("/signup");
  await page.locator("#org").fill(`E2E NBFC ${tag}`);
  await page.locator("#name").fill("Asha Maker");
  await page.locator("#email").fill(cred.email);
  await page.locator("#password").fill(cred.password);
  await page.getByTestId("signup-submit").click();
  await page.waitForURL(/\/cases$/);
  return cred;
}

async function launchDemo(page: Page, key: string): Promise<string> {
  await page.goto("/cases");
  await page.getByTestId(`launch-${key}`).click();
  await page.waitForURL(/\/cases\/[0-9a-f-]{36}$/);
  const id = page.url().split("/cases/")[1];
  await expect(page.getByTestId("kpi-score")).toBeVisible({ timeout: 300_000 });
  return id;
}

test("tampered stressed case end to end, then circular network and passport tamper", async ({ page }) => {
  const w = watch(page);

  // 0. Signed-out visitors are sent to sign in; then create a workspace
  await page.goto("/portfolio");
  await page.waitForURL(/\/login\?next=/);
  const admin = await signUp(page);
  await expect(page.getByTestId("user-menu")).toContainText("Asha Maker");

  // 1. Ingest the tampered demo case through the live pipeline
  const id = await launchDemo(page, "invisible_leverage_stressed");
  await expect(page.getByTestId("entity-name")).toHaveText("Shetty Precision Fabricators");

  // 2. KPIs and PDF flags
  const integrity = await page.getByTestId("kpi-integrity").locator(".num").first().innerText();
  expect(Number(integrity.split("/")[0])).toBeLessThan(60);
  await expect(page.getByTestId("ews-band").first()).toHaveText(/HIGH STRESS/);
  const score = Number(await page.getByTestId("kpi-score").locator(".num").first().innerText());
  expect(score).toBeGreaterThanOrEqual(300);
  expect(score).toBeLessThanOrEqual(900);
  await expect(page.getByTestId("shap-waterfall")).toBeVisible();

  // 3. Move a stress-test slider and see the Monte Carlo result change
  const before = await page.getByTestId("stress-dscr").innerText();
  const thumb = page.getByTestId("slider-churn").getByRole("slider");
  await thumb.focus();
  for (let i = 0; i < 12; i++) await page.keyboard.press("ArrowRight");
  await expect(page.getByTestId("stress-dscr")).not.toHaveText(before, { timeout: 30_000 });

  // 4. Ledger: PDF tamper card and Merkle leaf proof in the forensic drawer
  await page.goto(`/cases/${id}/ledger`);
  await expect(page.getByTestId("pdf-flags")).toContainText("FONT_DEVIATION");
  await page.getByTestId("ledger-row").first().click();
  await expect(page.getByTestId("forensic-drawer")).toBeVisible();
  await expect(page.getByTestId("attributions")).toBeVisible();
  await page.getByTestId("verify-leaf").click();
  await expect(page.getByTestId("leaf-result")).toContainText("Leaf included in signed root");
  await page.keyboard.press("Escape");

  // 5. Network graph on a circular-trading case
  const cid = await launchDemo(page, "circular_trading_textile");
  await page.goto(`/cases/${cid}/network`);
  await expect(page.getByTestId("network-graph").locator(".react-flow__node").first()).toBeVisible();
  const loops = Number(await page.getByTestId("cycle-count").innerText());
  expect(loops).toBeGreaterThan(0);
  await expect(page.getByTestId("cycle-row").first()).toContainText("→");
  await expect(page.getByTestId("gst-itc-variance")).toBeVisible();

  // 6. ₹1 tamper simulation on /verify
  await page.goto("/verify");
  await page.getByTestId("verify-case").selectOption(cid);
  await expect(page.getByTestId("passport-merkle-root")).toHaveText(/^[0-9a-f]{64}$/);
  await page.getByTestId("verify-original").click();
  await expect(page.getByTestId("verify-result")).toContainText("Verified");
  await page.getByTestId("simulate-tamper").click();
  await expect(page.getByTestId("verify-result")).toContainText("Rejected");
  await expect(page.getByTestId("tampered-leaf")).toContainText("Tampered leaf");

  // 7. Model card renders live benchmarks
  await page.goto("/models");
  await expect(page.getByTestId("gate")).toHaveText("Benchmark gate passed");
  await expect(page.getByTestId("confusion")).toBeVisible();

  // 8. Agents & decision: trajectory and four-eyes maker/checker
  await page.goto(`/cases/${cid}/decision`);
  await expect(page.getByTestId("trajectory")).toContainText("Seal Agent");
  await page.getByTestId("rec-approve").click();
  await expect(page.getByTestId("decision-status")).toHaveText(/PENDING CHECKER/);
  await page.getByTestId("checker-approve").click();
  await expect(page.getByTestId("decision-error")).toContainText("different");
  // Admin adds a checker on the team page, then the checker signs in and confirms
  await page.goto("/team");
  await page.locator("#tname").fill("Ravi Checker");
  const checkerEmail = admin.email.replace("asha.", "ravi.");
  await page.locator("#temail").fill(checkerEmail);
  await page.locator("#trole").selectOption("CHECKER");
  await page.locator("#tpw").fill("another-long-pass");
  await page.getByTestId("invite-submit").click();
  await expect(page.getByTestId("invite-msg")).toContainText("Added Ravi Checker");
  await page.getByRole("button", { name: "Sign out" }).click();
  await page.waitForURL(/\/login/);
  await page.locator("#email").fill(checkerEmail);
  await page.locator("#password").fill("another-long-pass");
  await page.getByTestId("login-submit").click();
  await page.waitForURL(/\/cases$/);
  await page.goto(`/cases/${cid}/decision`);
  await expect(page.getByTestId("you")).toContainText("Ravi Checker");
  await expect(page.getByTestId("rec-approve")).toBeDisabled();
  await page.getByTestId("checker-approve").click();
  await expect(page.getByTestId("decision-status")).toHaveText(/APPROVED/);

  // 9. Portfolio, audit, readiness, guide
  await page.goto("/portfolio");
  await expect(page.getByTestId("portfolio-table")).toContainText("Shetty Precision Fabricators");
  await page.goto("/audit");
  await expect(page.getByTestId("chain-status")).toContainText("Chain intact");
  await page.goto("/readiness");
  await expect(page.getByTestId("verdict")).toContainText("Not ready");
  await page.goto("/guide");
  await expect(page.getByTestId("glossary")).toContainText("Adjusted DSCR");

  // 10. Console: commands answered by the live API
  await page.goto("/console");
  const run = async (cmd: string) => { await page.getByTestId("console-input").fill(cmd); await page.getByTestId("console-input").press("Enter"); };
  await run(`use ${cid.slice(0, 8)}`);
  await expect(page.getByTestId("console")).toContainText("selected");
  await run("summary");
  await expect(page.getByTestId("console")).toContainText("Credit readiness score");
  await run("stress churn=50 delay=45 bps=300");
  await expect(page.getByTestId("console")).toContainText("Safe sanction limit");
  await run("tamper");
  await expect(page.getByTestId("console")).toContainText("REJECTED");
  await run("agents");
  await expect(page.getByTestId("console")).toContainText("Risk Agent");

  // 11. Landing page: public, numbers from the demo workspace, sign-in link
  await page.goto("/");
  await expect(page.getByTestId("ledger-cloud").first()).toBeVisible();
  await expect(page.getByTestId("landing-fig")).toContainText("Fig. 01");
  await expect(page.getByTestId("ledger-cloud")).toContainText("What you see");
  await page.getByTestId("landing-open-app").click();
  await expect(page).toHaveURL(/\/login$/);

  // 11b. Tenant isolation through the browser: a second workspace cannot open this case
  const other = await page.context().browser()!.newContext({ baseURL: page.url().split("/login")[0] });
  const p2 = await other.newPage();
  await signUp(p2);
  // fetch from inside the page (same origin, with that workspace's own session cookie)
  const status = await p2.evaluate(async (id) => (await fetch(`/api/v1/cases/${id}`)).status, cid);
  expect(status).toBe(404);
  await other.close();

  // 11c. Demo: a visitor gets a private copy and can play both maker and checker
  const demoCtx = await page.context().browser()!.newContext({ baseURL: page.url().split("/login")[0] });
  const pd = await demoCtx.newPage();
  await pd.goto("/");
  await pd.getByTestId("landing-demo").click();
  await pd.waitForURL(/\/cases$/);
  await expect(pd.getByTestId("user-menu")).toContainText("maker");
  await pd.getByTestId("demo-switch").click();
  await expect(pd.getByTestId("user-menu")).toContainText("checker");
  await demoCtx.close();

  // 12. API sanity through the site's own origin, and the global error budget
  const health = await page.evaluate(async () => (await fetch("/api/v1/health")).status);
  expect(health).toBe(200);
  expect(w.serverErrors, w.serverErrors.join("\n")).toEqual([]);
  expect(w.consoleErrors, w.consoleErrors.join("\n")).toEqual([]);
  // the only 401s allowed are from the signed-out visit to /portfolio in step 0: the page's data and the header's /me
  // (/auth/me may or may not land before the redirect, depending on network timing; nothing else may 401)
  expect(w.unauthorized, w.unauthorized.join("\n")).toContain("/api/v1/portfolio");
  expect(w.unauthorized.filter((u) => u !== "/api/v1/portfolio" && u !== "/api/v1/auth/me"), w.unauthorized.join("\n")).toEqual([]);
});
