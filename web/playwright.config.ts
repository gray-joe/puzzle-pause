import { defineConfig, devices } from '@playwright/test';
import dotenv from 'dotenv';
import { API_URL, BASE_URL, DB_PATH } from './e2e/config';

dotenv.config({ path: '.env.local' });

export default defineConfig({
    testDir: './e2e',
    fullyParallel: true,
    forbidOnly: !!process.env.CI,
    retries: process.env.CI ? 2 : 0,
    workers: process.env.CI ? 1 : undefined,
    reporter: 'html',
    webServer: [
        {
            command: `mkdir -p ../data && ${process.env.PYTHON ?? 'python3'} seed_dev.py && ${process.env.PYTHON ?? 'python3'} -m uvicorn app.main:app --host 127.0.0.1 --port 8001`,
            cwd: '../backend',
            url: `${API_URL}/api/health`,
            env: {
                DATABASE_URL: `sqlite:///${DB_PATH}`,
                JWT_SECRET: 'e2e-secret-key-not-used-outside-tests',
                ADMIN_EMAILS: 'admin@example.com',
                RATELIMIT_ENABLED: '0',
                PUZZLE_ENV: 'dev',
            },
        },
        {
            command: 'npm run dev -- --port 3001',
            url: BASE_URL,
            timeout: 120_000,
            env: {
                API_URL,
                ADMIN_EMAILS: 'admin@example.com',
                NEXT_DIST_DIR: '.next-e2e',
            },
        },
    ],
    use: {
        baseURL: BASE_URL,
        trace: 'on-first-retry',
    },

    projects: [
        {
            name: 'chromium',
            // Mobile-first coverage; keep Chromium for the existing local/CI browser install.
            use: { ...devices['Pixel 7'] },
        },
        {
            name: 'benchmark',
            testDir: './benchmark',
            testMatch: /text-puzzles\.spec\.ts/,
            // Up to MAX_GUESSES (3) model calls per test, each allowed up to 150s, plus retries
            // and page work — must exceed that, or a slow run is killed mid-play and the bot is
            // left with a half-finished attempt.
            timeout: 600_000,
            use: { ...devices['Desktop Chrome'] },
        },
        {
            // Ad-hoc run against one puzzle URL (local or live) — no DB seed dependency, since
            // it logs in via the benchmark-login bypass rather than needing seeded archive data.
            name: 'benchmark-single',
            testDir: './benchmark',
            testMatch: /single-puzzle\.spec\.ts/,
            timeout: 600_000,
            use: { ...devices['Desktop Chrome'] },
        },
        {
            // Today's daily puzzle, so the bots show on a league's today/weekly boards.
            name: 'benchmark-daily',
            testDir: './benchmark',
            testMatch: /daily\.spec\.ts/,
            timeout: 600_000,
            use: { ...devices['Desktop Chrome'] },
        },
    ],
});
