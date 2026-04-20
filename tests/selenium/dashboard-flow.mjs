import path from "node:path";
import { fileURLToPath } from "node:url";

import { Builder, By, until } from "selenium-webdriver";
import chrome from "selenium-webdriver/chrome.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const projectRoot = path.resolve(__dirname, "..", "..");
const baseUrl = process.env.E2E_BASE_URL ?? "http://localhost:3000";
const csvPath = process.env.E2E_CSV_PATH ?? path.join(projectRoot, "demo.csv");

const assert = (condition, message) => {
  if (!condition) {
    throw new Error(message);
  }
};

const run = async () => {
  const options = new chrome.Options()
    .addArguments("--headless=new")
    .addArguments("--no-sandbox")
    .addArguments("--disable-dev-shm-usage")
    .addArguments("--window-size=1400,1000");

  const driver = await new Builder()
    .forBrowser("chrome")
    .setChromeOptions(options)
    .build();

  try {
    await driver.get(baseUrl);

    const dashboardLink = await driver.wait(
      until.elementLocated(By.linkText("Open Dashboard")),
      20000,
    );
    await dashboardLink.click();

    await driver.wait(until.urlContains("/dashboard"), 15000);
    await driver.wait(until.elementLocated(By.css('[data-testid="dashboard-page"]')), 15000);

    const fileInput = await driver.findElement(By.css('[data-testid="csv-file-input"]'));
    await fileInput.sendKeys(csvPath);

    const runButton = await driver.findElement(By.css('[data-testid="run-pipeline-button"]'));
    await runButton.click();

    const successBanner = await driver.wait(
      until.elementLocated(By.css('[data-testid="pipeline-success"]')),
      45000,
    );

    const successText = await successBanner.getText();
    assert(
      successText.includes("Pipeline complete"),
      `Unexpected success message: ${successText}`,
    );

    await driver.wait(until.elementLocated(By.css('[data-testid="results-table"]')), 20000);
    const rows = await driver.findElements(By.css('[data-testid="result-row"]'));
    assert(rows.length > 0, "Expected at least one result row after pipeline run.");

    console.log(`Selenium flow passed with ${rows.length} result rows.`);
  } finally {
    await driver.quit();
  }
};

run().catch((error) => {
  console.error(`Selenium flow failed: ${error instanceof Error ? error.message : String(error)}`);
  process.exit(1);
});
