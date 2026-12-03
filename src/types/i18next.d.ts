import 'i18next';

// i18next 27 makes t() demand the {{variables}} of a string. Call sites pass
// plain string keys and a loose options bag, so the v26 types stay.
declare module 'i18next' {
  interface CustomTypeOptions {
    strictInterpolationChecks: false;
  }
}
