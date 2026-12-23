import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { LANGUAGE_OPTIONS, SUPPORTED_LANGUAGES } from '../../src/shared/languages.js';
import { createAppPreviewMockSdk } from '../../src/ui/scripts/appThemePreview.js';
import { APP_LINKS, DOCUMENTATION_LINKS } from '../../src/ui/scripts/versionCheck.js';

const projectRoot = fileURLToPath(new URL('../../', import.meta.url));
// 本 fork 的根目錄 README 是正體中文，其他語言（含 English）位於 docs/<language>/README.md。
const repository = 'https://github.com/endcpc/2fa/blob/main/';
const readme = (language) => (language === 'zh-TW' ? 'README.md' : `docs/${language}/README.md`);

describe('documentation links', () => {
	it('open an existing README in every language', () => {
		expect(Object.keys(DOCUMENTATION_LINKS)).toEqual([...SUPPORTED_LANGUAGES]);
		expect(DOCUMENTATION_LINKS['zh-TW']).toBe(repository + 'README.md');
		// 頁面預設為正體中文。
		expect(APP_LINKS.documentation).toBe(DOCUMENTATION_LINKS['zh-TW']);
		for (const language of SUPPORTED_LANGUAGES) {
			const link = DOCUMENTATION_LINKS[language];
			expect(link).toBe(repository + readme(language));
			expect(existsSync(join(projectRoot, link.slice(repository.length))), link).toBe(true);
		}
	});

	it.each([...SUPPORTED_LANGUAGES, undefined])('keeps the theme preview in sync with the host for %s', (language) => {
		const preview = createAppPreviewMockSdk({ config: { language, appearance: { packageId: 'preview' } } });
		expect(preview.sdk.getSnapshot().host.about.links.documentation).toBe(DOCUMENTATION_LINKS[language ?? 'en']);
		preview.dispose();
	});

	it.each(SUPPORTED_LANGUAGES)('links the %s language switcher to all canonical guides', (language) => {
		const file = join(projectRoot, readme(language));
		const source = readFileSync(file, 'utf8');
		const nav = source.match(/<!-- README_LANGUAGE_NAV_START -->([\s\S]*?)<!-- README_LANGUAGE_NAV_END -->/)[1];
		const links = [...nav.matchAll(/\[([^\]]+)\]\(([^)]+)\)/g)];
		expect(links).toHaveLength(LANGUAGE_OPTIONS.length);
		for (const { label, value } of LANGUAGE_OPTIONS) {
			const link = links.find(([, name]) => name === label);
			expect(link, label).toBeDefined();
			expect(resolve(dirname(file), link[2])).toBe(join(projectRoot, readme(value)));
		}
	});

	it('links the English guide back to the 正體中文 root README', () => {
		expect(readFileSync(join(projectRoot, 'docs/en/README.md'), 'utf8')).toContain('](../../README.md)');
	});
});
