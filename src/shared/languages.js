/** Language registry shared by the web app, API, exports and browser extensions. */
export const LANGUAGE_OPTIONS = Object.freeze(
	[
		{ value: 'zh-TW', label: '正體中文', nativeLocale: 'zh_TW' },
		{ value: 'en', label: 'English', nativeLocale: 'en' },
		{ value: 'ja', label: '日本語', nativeLocale: 'ja' },
		{ value: 'ko', label: '한국어', nativeLocale: 'ko' },
		{ value: 'de', label: 'Deutsch', nativeLocale: 'de' },
		{ value: 'fr', label: 'Français', nativeLocale: 'fr' },
		{ value: 'es', label: 'Español', nativeLocale: 'es' },
		{ value: 'pt-BR', label: 'Português (Brasil)', nativeLocale: 'pt_BR' },
		{ value: 'it', label: 'Italiano', nativeLocale: 'it' },
		{ value: 'ru', label: 'Русский', nativeLocale: 'ru' },
		{ value: 'tr', label: 'Türkçe', nativeLocale: 'tr' },
		{ value: 'id', label: 'Bahasa Indonesia', nativeLocale: 'id' },
		{ value: 'vi', label: 'Tiếng Việt', nativeLocale: 'vi' },
		{ value: 'th', label: 'ไทย', nativeLocale: 'th' },
	].map((option) => Object.freeze(option)),
);

export const SUPPORTED_LANGUAGES = Object.freeze(LANGUAGE_OPTIONS.map((option) => option.value));
export const LANGUAGE_PREFERENCES = Object.freeze(['auto', ...SUPPORTED_LANGUAGES]);
export const FALLBACK_LANGUAGE = 'en';

// 已移除簡體中文介面。舊版儲存的 zh-CN 偏好一律改用正體中文 (zh-TW)。
export const LEGACY_LANGUAGE_PREFERENCES = Object.freeze({ 'zh-CN': 'zh-TW' });

/** Returns a supported preference ('auto' or a language code), mapping legacy values; otherwise null. */
export function canonicalLanguagePreference(value) {
	if (typeof value !== 'string') {
		return null;
	}
	const trimmed = value.trim();
	if (LANGUAGE_PREFERENCES.includes(trimmed)) {
		return trimmed;
	}
	return Object.hasOwn(LEGACY_LANGUAGE_PREFERENCES, trimmed) ? LEGACY_LANGUAGE_PREFERENCES[trimmed] : null;
}

// This function is also serialized into standalone documents. Keep it free of
// module dependencies so bundled/minified Workers can safely embed its source.
export function normalizeLanguage(value) {
	if (typeof value !== 'string') {
		return null;
	}
	const tag = value.trim().toLowerCase().replace(/_/g, '-');
	// 只提供正體中文：所有中文語系（含 zh-CN、zh-Hans）一律對應到 zh-TW。
	if (/^zh(?:-|$)/.test(tag)) {
		return 'zh-TW';
	}
	const base = tag.split('-')[0];
	const codes = {
		en: 'en',
		ja: 'ja',
		ko: 'ko',
		de: 'de',
		fr: 'fr',
		es: 'es',
		pt: 'pt-BR',
		it: 'it',
		ru: 'ru',
		tr: 'tr',
		id: 'id',
		in: 'id',
		vi: 'vi',
		th: 'th',
	};
	return Object.prototype.hasOwnProperty.call(codes, base) ? codes[base] : null;
}
