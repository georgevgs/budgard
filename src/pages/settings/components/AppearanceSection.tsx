import { SurfaceCard } from '@/common/components/common/SurfaceCard';
import { Button } from '@/common/ui/button';
import { Switch } from '@/common/ui/switch';
import Moon from 'lucide-react/dist/esm/icons/moon';
import Monitor from 'lucide-react/dist/esm/icons/monitor';
import Sun from 'lucide-react/dist/esm/icons/sun';
import Sparkles from 'lucide-react/dist/esm/icons/sparkles';
import Check from 'lucide-react/dist/esm/icons/check';
import type { TranslateFunction } from '@/constants/translate';
import {
  ACCENT_COLORS,
  accentSwatch,
  type AccentColorKey,
} from '@/pages/settings/hooks/useAccentColor';
import type { Theme } from '@/common/hooks/useTheme';

type AppearanceSectionProps = {
  theme: Theme;
  accent: AccentColorKey;
  isHapticsSupported: boolean;
  areHapticsEnabled: boolean;
  onThemeSelect: (theme: Theme) => void;
  onAccentSelect: (key: AccentColorKey) => void;
  onHapticsToggle: (isEnabled: boolean) => void;
  t: TranslateFunction;
};

export const AppearanceSection = ({
  theme,
  accent,
  isHapticsSupported,
  areHapticsEnabled,
  onThemeSelect,
  onAccentSelect,
  onHapticsToggle,
  t,
}: AppearanceSectionProps) => {
  return (
    <section className="space-y-2">
      <p className="tile-label">{t('settings.appearance.title')}</p>
      <SurfaceCard>
        <div className="p-4 space-y-4">
          <div>
            <p className="mb-2.5 text-sm font-medium">
              {t('settings.appearance.theme')}
            </p>
            <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,7.5rem),1fr))] gap-2">
              {renderThemeButton('system', theme, onThemeSelect, t)}
              {renderThemeButton('light', theme, onThemeSelect, t)}
              {renderThemeButton('dark', theme, onThemeSelect, t)}
              {renderThemeButton('barbie', theme, onThemeSelect, t)}
            </div>
          </div>
          {renderAccentPicker(theme === 'barbie', accent, onAccentSelect, t)}
          {renderHapticsToggle(
            isHapticsSupported,
            areHapticsEnabled,
            onHapticsToggle,
            t,
          )}
        </div>
      </SurfaceCard>
    </section>
  );
};

const THEME_BUTTON =
  'h-auto min-h-11 rounded-[1.375rem] py-2 leading-snug whitespace-normal';

const THEME_ICONS: Record<Theme, typeof Sun> = {
  system: Monitor,
  light: Sun,
  dark: Moon,
  barbie: Sparkles,
};

const renderThemeButton = (
  themeName: Theme,
  currentTheme: string,
  setTheme: (theme: Theme) => void,
  t: TranslateFunction,
) => {
  const Icon = THEME_ICONS[themeName];
  const isActive = currentTheme === themeName;

  return (
    <Button
      key={themeName}
      variant={getThemeButtonVariant(isActive)}
      size="sm"
      onClick={() => setTheme(themeName)}
      className={getThemeButtonClass(themeName, isActive)}
    >
      <Icon className="h-4 w-4" />
      {t(`theme.${themeName}`)}
    </Button>
  );
};

const getThemeButtonVariant = (isActive: boolean): 'default' | 'outline' => {
  if (isActive) {
    return 'default';
  }

  return 'outline';
};

const getThemeButtonClass = (themeName: string, isActive: boolean): string => {
  // The one place a theme's own colour is shown while that theme is NOT on, so
  // it reads its swatch from the palette rather than from the live tokens.
  if ('barbie' === themeName && false === isActive) {
    return `${THEME_BUTTON} text-[hsl(var(--barbie-swatch))]`;
  } else {
    return THEME_BUTTON;
  }
};

const renderAccentPicker = (
  isBarbie: boolean,
  accent: AccentColorKey,
  setAccent: (key: AccentColorKey) => void,
  t: TranslateFunction,
) => {
  if (isBarbie) {
    return null;
  }

  return (
    <div>
      <p className="mb-2.5 text-sm font-medium">
        {t('settings.appearance.accentColor')}
      </p>
      <div className="grid grid-cols-[repeat(4,auto)] justify-between gap-y-3 sm:grid-cols-[repeat(8,auto)]">
        {ACCENT_COLORS.map((color) => {
          const isSelected = color.key === accent;

          return (
            <button
              key={color.key}
              type="button"
              onClick={() => setAccent(color.key)}
              className="relative size-[44px] rounded-full border-2 border-background ring-1 ring-border/60 transition-transform hover:scale-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
              style={{
                backgroundColor: accentSwatch(color),
              }}
              aria-label={t(`accent.colors.${color.key}`)}
              aria-pressed={isSelected}
            >
              {renderAccentCheck(isSelected)}
            </button>
          );
        })}
      </div>
    </div>
  );
};

const renderAccentCheck = (isSelected: boolean) => {
  if (!isSelected) {
    return null;
  }

  return (
    <span className="absolute inset-0 m-auto flex h-6 w-6 items-center justify-center rounded-full bg-foreground">
      <Check className="h-3.5 w-3.5 text-background" />
    </span>
  );
};

const renderHapticsToggle = (
  isSupported: boolean,
  isEnabled: boolean,
  onToggle: (isEnabled: boolean) => void,
  t: TranslateFunction,
) => {
  if (!isSupported) {
    return null;
  }

  return (
    <div className="flex items-center justify-between gap-4 border-t border-border/50 pt-4">
      <div>
        <p className="text-sm">{t('settings.appearance.haptics')}</p>
        <p className="text-xs text-muted-foreground">
          {t('settings.appearance.hapticsDescription')}
        </p>
      </div>
      <Switch
        checked={isEnabled}
        onCheckedChange={onToggle}
        aria-label={t('settings.appearance.haptics')}
      />
    </div>
  );
};
