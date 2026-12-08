/**
 * 防迴歸：模板字串生成的前端指令碼必須語法合法。
 *
 * 歷史問題：src/ui/scripts/googleMigration.js 某處 `.join('\n')` 寫在普通模板字面量裡，
 * `\n` 被提前解釋成真換行，最終產物是非法 JS（字串字面量裡夾真換行）。
 * 該 bug 只在執行時載入指令碼時才會暴露，import-code.test.js 只解析 getImportCode()，
 * 覆蓋不到 Google Migration 和整包指令碼。
 *
 * 這組測試對每個生成指令碼的 module getter 和 index.js 的組合入口做 new Function() parse。
 */

import { describe, expect, it } from 'vitest';

import { getAuthCode } from '../../src/ui/scripts/auth.js';
import { getBackupCode } from '../../src/ui/scripts/backup.js';
import { getCoreCode } from '../../src/ui/scripts/core.js';
import { getExportCode } from '../../src/ui/scripts/export.js';
import { getGoogleMigrationCode } from '../../src/ui/scripts/googleMigration.js';
import { getImportCode } from '../../src/ui/scripts/import/index.js';
import { getCoreScripts, getModuleCode, getScripts } from '../../src/ui/scripts/index.js';
import { getModuleLoaderCode } from '../../src/ui/scripts/moduleLoader.js';
import { getOTPCode } from '../../src/ui/scripts/otp.js';
import { getPWACode } from '../../src/ui/scripts/pwa.js';
import { getQRCodeCode } from '../../src/ui/scripts/qrcode.js';
import { getSearchCode } from '../../src/ui/scripts/search.js';
import { getSettingsCode } from '../../src/ui/scripts/settings.js';
import { getStateCode } from '../../src/ui/scripts/state.js';
import { getToolsCode } from '../../src/ui/scripts/tools.js';
import { getUICode } from '../../src/ui/scripts/ui.js';
import { getUtilsCode } from '../../src/ui/scripts/utils.js';

function assertParses(label, code) {
	expect(typeof code).toBe('string');
	expect(code.length).toBeGreaterThan(0);
	try {
		// eslint-disable-next-line no-new-func
		new Function(code);
	} catch (error) {
		throw new Error(`${label} emits invalid JS: ${error.message}`);
	}
}

describe('emitted script modules parse as valid JavaScript', () => {
	it.each([
		['state', getStateCode],
		['auth', getAuthCode],
		['otp', getOTPCode],
		['ui', getUICode],
		['search', getSearchCode],
		['export', getExportCode],
		['qrcode', getQRCodeCode],
		['import', getImportCode],
		['backup', getBackupCode],
		['tools', getToolsCode],
		['settings', getSettingsCode],
		['googleMigration', getGoogleMigrationCode],
		['core', getCoreCode],
		['utils', getUtilsCode],
		['pwa', getPWACode],
		['moduleLoader', getModuleLoaderCode],
	])('%s', (name, getter) => {
		assertParses(name, getter());
	});
});

describe('emitted script aggregators parse as valid JavaScript', () => {
	it('getScripts (full inline bundle)', () => {
		assertParses('getScripts', getScripts());
	});

	it('getCoreScripts (core-only bundle for lazy-loaded mode)', () => {
		assertParses('getCoreScripts', getCoreScripts());
	});

	it.each(['import', 'export', 'backup', 'qrcode', 'tools', 'googleMigration'])('lazy-loaded module %s via getModuleCode', (name) => {
		assertParses(`getModuleCode(${name})`, getModuleCode(name));
	});
});

describe('googleMigration specific regression guards', () => {
	it('does not emit a raw LF inside a single-quoted JS string literal', () => {
		// 典型症狀：}).join('
		// ');  ← 模板字面量裡的 \n 被提前展開成真換行
		const code = getGoogleMigrationCode();
		expect(/'\n'/.test(code)).toBe(false);
		// 期望是字面的 backslash+n（兩個字元），JS 執行時才解析為換行
		expect(code).toContain("join('\\n')");
	});
});
