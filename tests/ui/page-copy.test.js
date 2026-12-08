import { describe, expect, it } from 'vitest';

import { createMainPage } from '../../src/ui/page.js';

describe('settings page copy', () => {
	it('explains that the default export format also applies to newly created backups', async () => {
		const response = await createMainPage({ lazyLoad: false });
		const html = await response.text();

		expect(html).toContain('也會用於新建立的手動備份、自動備份和遠端自動備份檔案');
		expect(html).not.toContain('不會改變內部備份的完整格式');
	});
});
