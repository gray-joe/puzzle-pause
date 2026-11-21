// @vitest-environment node
import { describe, expect, it } from 'vitest';
import path from 'path';
import config from '../../playwright.config';
import { API_URL, BASE_URL, DB_PATH } from '../../e2e/config';

describe('browser test isolation', () => {
    it('seeds only a dedicated database and starts its own servers', () => {
        expect(DB_PATH).not.toBe(path.resolve('../data/puzzle.db'));
        expect(config.use?.baseURL).toBe(BASE_URL);
        const servers = config.webServer as { env: Record<string, string>; url: string }[];
        expect(servers[0].env.DATABASE_URL).toBe(`sqlite:///${DB_PATH}`);
        expect(servers[0].url).toBe(`${API_URL}/api/health`);
        expect(servers[1].env.API_URL).toBe(API_URL);
        expect(servers[1].env.NEXT_DIST_DIR).toBe('.next-e2e');
        expect(BASE_URL).not.toBe('http://localhost:3000');
    });
});
