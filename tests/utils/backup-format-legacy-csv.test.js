import { describe, it, expect } from 'vitest';
import { decodeBackupContent } from '../../src/utils/backup-format.js';

describe('舊版簡體欄位 CSV 備份相容', () => {
	it('仍能解析簡體欄位名稱的 CSV 備份', () => {
		const csv = '服务名称,账户信息,密钥,类型,位数,周期(秒),算法,计数器\nGitHub,me@example.com,JBSWY3DPEHPK3PXP,TOTP,6,30,SHA1,0\n';
		const result = decodeBackupContent(csv, 'csv');
		const secrets = Array.isArray(result) ? result : result.secrets;
		expect(secrets).toHaveLength(1);
		expect(secrets[0].name).toBe('GitHub');
		expect(secrets[0].account).toBe('me@example.com');
		expect(secrets[0].secret).toBe('JBSWY3DPEHPK3PXP');
	});
});
