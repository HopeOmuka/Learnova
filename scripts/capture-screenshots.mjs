/**
 * Capture the interface screenshots used in the KSEF documents.
 *
 * Needs Microsoft Edge and playwright-core (not a saved dependency):
 *   npm install --no-save playwright-core
 *   npm start            # in another terminal, http://localhost:4000
 *   node scripts/capture-screenshots.mjs [output-directory]
 *
 * The default output is ksef/assets/screenshots. The viewport matches the
 * frames used on the display board and in the slides, and the device scale is
 * doubled so the images stay sharp when printed.
 */
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright-core';

const BASE = process.env.LEARNOVA_URL || 'http://localhost:4000';
const outDir = path.resolve(process.argv[2] || 'ksef/assets/screenshots');
fs.mkdirSync(outDir, { recursive: true });

const viewport = { width: 1296, height: 862 };

async function newContext(browser) {
  const context = await browser.newContext({ viewport, deviceScaleFactor: 2 });
  // Suppress the first-run onboarding tours so the screenshots show the page.
  await context.addInitScript(() => {
    try {
      localStorage.setItem('learnova.tour.student.v1', 'seen');
      localStorage.setItem('learnova.tour.teacher.v1', 'seen');
    } catch {
      // Storage is unavailable on about:blank; ignore.
    }
  });
  return context;
}

async function signIn(page, email, password) {
  await page.goto(`${BASE}/login`, { waitUntil: 'networkidle' });
  await page.fill('input[type="email"]', email);
  await page.fill('input[type="password"]', password);
  await page.click('form button[type="submit"]');
  await page.waitForURL(/\/(student|teacher)\//, { timeout: 60000 });
  await page.waitForLoadState('networkidle');
}

async function shot(page, name, selector) {
  if (selector) await page.waitForSelector(selector, { timeout: 60000 });
  // Give charts, score rings and the analysis panels a moment to settle.
  await page.waitForTimeout(1500);
  const file = path.join(outDir, name);
  await page.screenshot({ path: file, type: 'jpeg', quality: 92 });
  console.log('wrote', file);
}

const browser = await chromium.launch({ channel: 'msedge', headless: true });
try {
  const studentContext = await newContext(browser);
  const studentPage = await studentContext.newPage();
  await signIn(studentPage, 'hope@learnova.local', 'password123');
  await studentPage.goto(`${BASE}/student/overview`, { waitUntil: 'networkidle' });
  await shot(studentPage, 'student_priority.jpeg', '[data-tour="task-list"]');
  await studentContext.close();

  const teacherContext = await newContext(browser);
  const teacherPage = await teacherContext.newPage();
  await signIn(teacherPage, 'teacher@learnova.local', 'password123');
  await teacherPage.goto(`${BASE}/teacher/overview`, { waitUntil: 'networkidle' });
  await shot(teacherPage, 'teacher_reports.jpeg', '.panel-card');
  await teacherPage.goto(`${BASE}/teacher/evaluation`, { waitUntil: 'networkidle' });
  await shot(teacherPage, 'teacher_evaluation.jpeg', '.stats-grid');
  await teacherContext.close();
} finally {
  await browser.close();
}
