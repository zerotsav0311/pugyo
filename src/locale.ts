import { getLocales } from 'expo-localization';

import type { Units } from './lib/units';

const locales = getLocales();

/** Miles where road signs use miles (US, UK), kilometres everywhere else. */
export const units: Units =
  locales[0]?.measurementSystem === 'us' || locales[0]?.measurementSystem === 'uk'
    ? 'imperial'
    : 'metric';

/** The phone's languages in order, e.g. "ne-NP,en-US", so place names come back readable. */
export const languages = locales.map((l) => l.languageTag).join(',') || 'en';
