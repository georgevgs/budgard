/**
 * WCAG 2.1 contrast maths over the bare HSL triples the tokens are written in.
 *
 * Exists so contrast is a thing the build checks rather than a thing someone
 * remembers to check: `tokens.test.ts` runs every filled control's colour pair
 * through `contrastRatio` and fails when a hue drifts past the threshold.
 */

const toChannels = (value: string): [number, number, number] => {
  const [hue, saturation, lightness] = value
    .split(' ')
    .map((part) => Number.parseFloat(part));

  const light = lightness / 100;
  const chroma = (saturation / 100) * Math.min(light, 1 - light);

  const channel = (offset: number): number => {
    const position = (offset + hue / 30) % 12;

    return (
      light - chroma * Math.max(-1, Math.min(position - 3, 9 - position, 1))
    );
  };

  return [channel(0), channel(8), channel(4)];
};

const toLinear = (channel: number): number => {
  if (channel <= 0.03928) {
    return channel / 12.92;
  } else {
    return Math.pow((channel + 0.055) / 1.055, 2.4);
  }
};

/** Relative luminance, 0 (black) to 1 (white). */
const luminance = (hsl: string): number => {
  const [red, green, blue] = toChannels(hsl).map(toLinear);

  return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
};

/** Contrast between two HSL triples, 1 (identical) to 21 (black on white). */
export const contrastRatio = (
  foreground: string,
  background: string,
): number => {
  const first = luminance(foreground);
  const second = luminance(background);
  const lighter = Math.max(first, second);
  const darker = Math.min(first, second);

  return (lighter + 0.05) / (darker + 0.05);
};

/** WCAG AA for body-sized text, the bar every button label has to clear. */
export const AA_TEXT = 4.5;

/** WCAG AA for large text, icons and UI boundaries. */
export const AA_LARGE = 3;

// APCA 0.0.98G-4g, the constants published with apca-w3. WCAG 2 treats a
// light-on-dark pair as the mirror of dark-on-light, APCA does not, which is
// why white on the brand orange and near-black on it rate almost the same
// here while WCAG 2 puts them three times apart.
const APCA = {
  mainTrc: 2.4,
  red: 0.2126729,
  green: 0.7151522,
  blue: 0.072175,
  normalBackground: 0.56,
  normalText: 0.57,
  reverseText: 0.62,
  reverseBackground: 0.65,
  blackThreshold: 0.022,
  blackClamp: 1.414,
  scale: 1.14,
  offset: 0.027,
  deltaMinimum: 0.0005,
  lowClip: 0.1,
};

/** APCA screen luminance. A plain power curve, not the WCAG piecewise one. */
const screenLuminance = (hsl: string): number => {
  const [red, green, blue] = toChannels(hsl).map((channel) =>
    Math.pow(channel, APCA.mainTrc),
  );

  return APCA.red * red + APCA.green * green + APCA.blue * blue;
};

/** Soft clamp near black, so very dark pairs are not overrated. */
const clampBlack = (luminance: number): number => {
  if (luminance > APCA.blackThreshold) {
    return luminance;
  } else {
    return (
      luminance + Math.pow(APCA.blackThreshold - luminance, APCA.blackClamp)
    );
  }
};

const darkOnLight = (text: number, background: number): number => {
  const contrast =
    (Math.pow(background, APCA.normalBackground) -
      Math.pow(text, APCA.normalText)) *
    APCA.scale;

  if (contrast < APCA.lowClip) {
    return 0;
  } else {
    return contrast - APCA.offset;
  }
};

const lightOnDark = (text: number, background: number): number => {
  const contrast =
    (Math.pow(background, APCA.reverseBackground) -
      Math.pow(text, APCA.reverseText)) *
    APCA.scale;

  if (contrast > -APCA.lowClip) {
    return 0;
  } else {
    return contrast + APCA.offset;
  }
};

const polarContrast = (text: number, background: number): number => {
  if (background > text) {
    return darkOnLight(text, background);
  } else {
    return lightOnDark(text, background);
  }
};

/**
 * APCA lightness contrast (Lc) of text on a background, both HSL triples.
 * Positive for dark text on a light ground, negative for light on dark, so a
 * bar is compared against the absolute value. Lc 60 suits body text, Lc 45
 * large or bold text.
 */
export const apcaContrast = (text: string, background: string): number => {
  const textLuminance = clampBlack(screenLuminance(text));
  const backgroundLuminance = clampBlack(screenLuminance(background));

  if (Math.abs(backgroundLuminance - textLuminance) < APCA.deltaMinimum) {
    return 0;
  } else {
    return polarContrast(textLuminance, backgroundLuminance) * 100;
  }
};
