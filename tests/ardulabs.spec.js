const { test, expect } = require("@playwright/test");

const BASE_URL = "https://ardu-labs.vercel.app";
const ADMIN_USERNAME = process.env.ADMIN_USERNAME || "admin";
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || "22050974086";

async function fillLoginForm(page, username, password) {
  const usernameInput = page
    .getByLabel("Username")
    .or(page.getByPlaceholder("Contoh: aryawangi"));
  const passwordInput = page
    .getByLabel("Password")
    .or(page.getByPlaceholder("angkatan,kelas,absen"));

  await expect(usernameInput).toBeVisible();
  await usernameInput.fill(username);
  await passwordInput.fill(password);
}

test.describe("Smoke & BlackBox Check Ardu-Labs", () => {
  test("Halaman login tampil dan tidak ada error aplikasi", async ({
    page,
  }) => {
    const appConsoleErrors = [];
    const failedAppRequests = [];

    page.on("console", (msg) => {
      if (msg.type() === "error") {
        const text = msg.text();
        if (
          !text.includes("status of 404") &&
          !text.includes("ERR_BLOCKED_BY_ORB")
        ) {
          appConsoleErrors.push(text);
        }
      }
    });

    page.on("response", (res) => {
      if (res.status() >= 400 && res.url().startsWith(BASE_URL)) {
        failedAppRequests.push(`${res.status()} ${res.url()}`);
      }
    });

    page.on("requestfailed", (req) => {
      const url = req.url();
      const errText = req.failure()?.errorText || "unknown";
      if (url.startsWith(BASE_URL) && !errText.includes("ERR_BLOCKED_BY_ORB")) {
        failedAppRequests.push(`FAILED ${url} (${errText})`);
      }
    });

    await page.goto(BASE_URL, { waitUntil: "domcontentloaded" });
    await expect(
      page.getByRole("heading", { name: "ARDU-LABS" }),
    ).toBeVisible();
    await expect(page.getByRole("button", { name: "Masuk" })).toBeVisible();

    expect(
      failedAppRequests,
      `Failed app requests:\n${failedAppRequests.join("\n")}`,
    ).toEqual([]);
    expect(
      appConsoleErrors,
      `Console errors:\n${appConsoleErrors.join("\n")}`,
    ).toEqual([]);
  });

  test("Percobaan login dengan akun salah memunculkan pesan gagal", async ({
    page,
  }) => {
    await page.goto(BASE_URL, { waitUntil: "domcontentloaded" });
    await fillLoginForm(page, "user_salah_test", "password_salah");

    const [failedLoginResponse] = await Promise.all([
      page.waitForResponse(
        (res) => res.url().includes("/api/auth/login") && res.status() >= 400,
      ),
      page.getByRole("button", { name: "Masuk" }).click(),
    ]);

    expect(failedLoginResponse.status()).toBeGreaterThanOrEqual(400);
    await expect(page.locator("body")).toContainText(
      /salah|gagal|tidak valid|login/i,
    );
  });

  test("Login admin berhasil dan masuk ke dashboard admin", async ({
    page,
  }) => {
    const appConsoleErrors = [];

    page.on("console", (msg) => {
      if (msg.type() === "error") {
        const text = msg.text();
        if (
          !text.includes("status of 404") &&
          !text.includes("ERR_BLOCKED_BY_ORB")
        ) {
          appConsoleErrors.push(text);
        }
      }
    });

    await page.goto(BASE_URL, { waitUntil: "domcontentloaded" });
    await fillLoginForm(page, ADMIN_USERNAME, ADMIN_PASSWORD);

    const [loginResponse] = await Promise.all([
      page.waitForResponse((res) => res.url().includes("/api/auth/login")),
      page.getByRole("button", { name: "Masuk" }).click(),
    ]);

    const responseBody = await loginResponse.text();
    expect(
      loginResponse.status(),
      `Login gagal (${loginResponse.status()}): ${responseBody}`,
    ).toBe(200);

    await page.waitForURL(/\/admin\//i, { timeout: 10000 });
    await expect(page.locator("body")).toBeVisible();
    expect(
      appConsoleErrors,
      `Console errors:\n${appConsoleErrors.join("\n")}`,
    ).toEqual([]);
  });
});
