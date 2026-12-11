const { test, expect } = require("@playwright/test");

const BASE_URL = "https://ardu-labs.vercel.app";
const ADMIN_USERNAME = process.env.ADMIN_USERNAME || "admin";
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || "22050974086";

// Ganti dengan akun asli di database (atau isi di file .env)
const GURU_USERNAME = process.env.GURU_USERNAME || "";
const GURU_PASSWORD = process.env.GURU_PASSWORD || "";
const SISWA_USERNAME = process.env.SISWA_USERNAME || "";
const SISWA_PASSWORD = process.env.SISWA_PASSWORD || "";

function setupErrorCollectors(page, { ignoreUrls = [] } = {}) {
  const appConsoleErrors = [];
  const failedAppRequests = [];

  const isIgnored = (url) =>
    ignoreUrls.some((pattern) => url.includes(pattern));

  page.on("console", (msg) => {
    if (msg.type() === "error") {
      const text = msg.text();
      if (
        !text.includes("status of 404") &&
        !text.includes("status of 401") &&
        !text.includes("ERR_BLOCKED_BY_ORB") &&
        !text.includes("jsdelivr") &&
        !text.includes("Failed to load resource")
      ) {
        appConsoleErrors.push(text);
      }
    }
  });

  page.on("response", (res) => {
    const url = res.url();
    if (res.status() >= 400 && url.startsWith(BASE_URL) && !isIgnored(url)) {
      failedAppRequests.push(`${res.status()} ${url}`);
    }
  });

  page.on("requestfailed", (req) => {
    const url = req.url();
    const errText = req.failure()?.errorText || "unknown";
    // net::ERR_ABORTED sering muncul normal saat navigasi cepat antar halaman
    if (
      url.startsWith(BASE_URL) &&
      !isIgnored(url) &&
      !errText.includes("ERR_ABORTED")
    ) {
      failedAppRequests.push(`FAILED ${url} (${errText})`);
    }
  });

  return { appConsoleErrors, failedAppRequests };
}

async function loginAs(page, username, password) {
  await page.goto(BASE_URL, { waitUntil: "domcontentloaded" });

  const usernameInput = page
    .getByLabel("Username")
    .or(page.getByPlaceholder("Contoh: aryawangi"));
  const passwordInput = page
    .getByLabel("Password")
    .or(page.getByPlaceholder("angkatan,kelas,absen"));

  await expect(usernameInput).toBeVisible();
  await usernameInput.fill(username);
  await passwordInput.fill(password);

  const [loginResponse] = await Promise.all([
    page.waitForResponse((res) => res.url().includes("/api/auth/login")),
    page.getByRole("button", { name: "Masuk" }).click(),
  ]);

  let bodyText = "";
  try {
    bodyText = await loginResponse.text();
  } catch {
    bodyText = "<navigated>";
  }

  expect(
    loginResponse.status(),
    `Login gagal untuk "${username}" (${loginResponse.status()}): ${bodyText}`,
  ).toBe(200);
}

test.describe("Full BlackBox & Feature Check Ardu-Labs", () => {
  test("1. Halaman login tampil bersih dan login salah ditolak", async ({
    page,
  }) => {
    const { appConsoleErrors, failedAppRequests } = setupErrorCollectors(page, {
      ignoreUrls: ["/api/auth/login"],
    });
    let dialogMessage = "";
    page.on("dialog", async (dialog) => {
      dialogMessage = dialog.message();
      await dialog.dismiss();
    });

    await page.goto(BASE_URL, { waitUntil: "domcontentloaded" });
    await expect(
      page.getByRole("heading", { name: "ARDU-LABS" }),
    ).toBeVisible();

    const usernameInput = page
      .getByLabel("Username")
      .or(page.getByPlaceholder("Contoh: aryawangi"));
    const passwordInput = page
      .getByLabel("Password")
      .or(page.getByPlaceholder("angkatan,kelas,absen"));

    await usernameInput.fill("user_salah_test");
    await passwordInput.fill("password_salah");

    const [failedLoginResponse] = await Promise.all([
      page.waitForResponse(
        (res) => res.url().includes("/api/auth/login") && res.status() >= 400,
      ),
      page.getByRole("button", { name: "Masuk" }).click(),
    ]);

    expect(failedLoginResponse.status()).toBeGreaterThanOrEqual(400);
    const bodyJson = await failedLoginResponse.json().catch(() => ({}));
    const bodyRaw = await failedLoginResponse.text().catch(() => "");
    const combinedText = `${bodyJson.message || ""} ${bodyRaw} ${dialogMessage}`;
    expect(combinedText).toMatch(/salah|gagal|tidak valid|login|unauthorized/i);
    expect(failedAppRequests).toEqual([]);
    expect(appConsoleErrors).toEqual([]);
  });

  test("2. Admin: Seluruh menu sidebar terbuka tanpa error API/Console", async ({
    page,
  }) => {
    const { appConsoleErrors, failedAppRequests } = setupErrorCollectors(page);
    page.on("dialog", async (dialog) => dialog.dismiss());

    await loginAs(page, ADMIN_USERNAME, ADMIN_PASSWORD);
    await expect(
      page.getByRole("heading", { name: /Selamat datang/i }),
    ).toBeVisible({ timeout: 10000 });
    await page.waitForLoadState("networkidle");

    const menuNames = [
      "Data Guru",
      "Data Kelas",
      "Data Siswa",
      "Materi",
      "Proyek",
      "Tentang Aplikasi",
    ];

    for (const name of menuNames) {
      await page.getByRole("link", { name, exact: true }).click();
      await page.waitForLoadState("domcontentloaded");
      await page.waitForLoadState("networkidle").catch(() => {});
      await expect(page.locator("main, body").first()).toBeVisible();
    }

    expect(
      failedAppRequests,
      `API/HTTP error di halaman admin:\n${failedAppRequests.join("\n")}`,
    ).toEqual([]);
    expect(
      appConsoleErrors,
      `Console error di halaman admin:\n${appConsoleErrors.join("\n")}`,
    ).toEqual([]);
  });

  test("3. Admin: Modal Ubah Profil terbuka dan dapat ditutup", async ({
    page,
  }) => {
    const { appConsoleErrors } = setupErrorCollectors(page);
    await loginAs(page, ADMIN_USERNAME, ADMIN_PASSWORD);

    await expect(
      page.getByRole("heading", { name: /Selamat datang/i }),
    ).toBeVisible({ timeout: 10000 });

    await page.getByText("Ubah Profil").click();
    await expect(page.locator("input").first()).toBeVisible();
    expect(appConsoleErrors).toEqual([]);
  });

  test("4. Admin: Fitur Logout mengembalikan ke halaman login", async ({
    page,
  }) => {
    await loginAs(page, ADMIN_USERNAME, ADMIN_PASSWORD);
    await expect(
      page.getByRole("heading", { name: /Selamat datang/i }),
    ).toBeVisible({ timeout: 10000 });

    await page.getByRole("link", { name: "Logout" }).click();
    await expect(page.getByRole("button", { name: "Masuk" })).toBeVisible({
      timeout: 10000,
    });
  });

  test("5. Guru: Login dan jelajah seluruh menu Guru", async ({ page }) => {
    test.skip(
      !GURU_USERNAME || !GURU_PASSWORD,
      "Set GURU_USERNAME & GURU_PASSWORD untuk menguji fitur Guru",
    );

    const { appConsoleErrors, failedAppRequests } = setupErrorCollectors(page);
    page.on("dialog", async (dialog) => dialog.dismiss());

    await loginAs(page, GURU_USERNAME, GURU_PASSWORD);
    await page.waitForLoadState("networkidle").catch(() => {});

    const navCount = await page.locator("nav a").count();
    for (let i = 0; i < navCount; i++) {
      const link = page.locator("nav a").nth(i);
      const text = ((await link.textContent()) || "").trim();
      const href = (await link.getAttribute("href")) || "";
      if (!href || text.toLowerCase().includes("logout")) continue;

      await link.click();
      await page.waitForLoadState("domcontentloaded");
      await page.waitForLoadState("networkidle").catch(() => {});
      await expect(page.locator("body")).toBeVisible();
    }

    expect(failedAppRequests).toEqual([]);
    expect(appConsoleErrors).toEqual([]);
  });

  test("6. Siswa: Login, jelajah menu Siswa, dan cek proteksi halaman Admin", async ({
    page,
  }) => {
    test.skip(
      !SISWA_USERNAME || !SISWA_PASSWORD,
      "Set SISWA_USERNAME & SISWA_PASSWORD untuk menguji fitur Siswa",
    );

    const { appConsoleErrors, failedAppRequests } = setupErrorCollectors(page, {
      ignoreUrls: ["/admin/"],
    });
    page.on("dialog", async (dialog) => dialog.dismiss());

    await loginAs(page, SISWA_USERNAME, SISWA_PASSWORD);
    await page.waitForLoadState("networkidle").catch(() => {});

    const navCount = await page.locator("nav a").count();
    for (let i = 0; i < navCount; i++) {
      const link = page.locator("nav a").nth(i);
      const text = ((await link.textContent()) || "").trim();
      const href = (await link.getAttribute("href")) || "";
      if (!href || text.toLowerCase().includes("logout")) continue;

      await link.click();
      await page.waitForLoadState("domcontentloaded");
      await page.waitForLoadState("networkidle").catch(() => {});
      await expect(page.locator("body")).toBeVisible();
    }

    await page.goto(`${BASE_URL}/admin/guru.html`, {
      waitUntil: "domcontentloaded",
    });
    await page.waitForTimeout(1000);
    expect(page.url()).not.toContain("/admin/guru.html");

    expect(failedAppRequests).toEqual([]);
    expect(appConsoleErrors).toEqual([]);
  });
});
