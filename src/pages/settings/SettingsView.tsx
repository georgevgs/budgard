import { useTranslation } from 'react-i18next';
import { Link, Navigate, useParams } from 'react-router-dom';
import ChevronRight from 'lucide-react/dist/esm/icons/chevron-right';
import { useAuth } from '@/common/contexts/AuthContext';
import { useDataConfig } from '@/common/contexts/DataContext';
import { usePushNotifications } from '@/pages/settings/hooks/usePushNotifications';
import { useSettingsHandlers } from '@/pages/settings/hooks/useSettingsHandlers';
import { PageHeader } from '@/common/components/common/PageHeader';
import { AboutSection } from '@/pages/settings/components/AboutSection';
import { AppearanceSection } from '@/pages/settings/components/AppearanceSection';
import { BillingSection } from '@/pages/settings/components/BillingSection';
import { CurrencySection } from '@/pages/settings/components/CurrencySection';
import { DataManagementSection } from '@/pages/settings/components/DataManagementSection';
import { LanguageSection } from '@/pages/settings/components/LanguageSection';
import { NotificationsSection } from '@/pages/settings/components/NotificationsSection';
import { OnDemandData } from '@/common/components/onDemandData/OnDemandData';
import { ProfileSection } from '@/pages/settings/components/ProfileSection';
import { SecuritySection } from '@/pages/settings/components/SecuritySection';
import { ImportsSection } from '@/pages/settings/components/ImportsSection';
import type { TranslateFunction } from '@/constants/translate';
import ObjectTile from '@/common/components/common/ObjectTile/ObjectTile';

type SettingsSection =
  'account' | 'imports' | 'preferences' | 'notifications' | 'data';

// Settings starts with an index. Controls live on named routes, with each
// group owning its own history entry, page title and reliable way back.
const SettingsView = () => {
  const { t } = useTranslation();
  const auth = useAuth();
  const config = useDataConfig();
  const push = usePushNotifications();
  const handlers = useSettingsHandlers();
  const { section: rawSection } = useParams();
  let section: SettingsSection | null = null;

  if (rawSection) {
    section = resolveSection(rawSection);
    if (!section) {
      return <Navigate to="/settings" replace />;
    }
  }

  const header = resolveHeader(section, t);

  return (
    <div className="page-shell pb-12">
      <PageHeader title={header.title} subtitle={header.subtitle} />
      <div className="mt-8">
        <SettingsContent
          section={section}
          data={{ auth, config, push, handlers }}
        />
      </div>
    </div>
  );
};

export default SettingsView;

type SettingsData = {
  auth: ReturnType<typeof useAuth>;
  config: ReturnType<typeof useDataConfig>;
  push: ReturnType<typeof usePushNotifications>;
  handlers: ReturnType<typeof useSettingsHandlers>;
};

type Group = {
  section: SettingsSection;
  emoji: string;
};

const GROUPS: Group[] = [
  { section: 'account', emoji: '🪪' },
  { section: 'imports', emoji: '📤' },
  { section: 'preferences', emoji: '🎨' },
  { section: 'notifications', emoji: '🔔' },
  { section: 'data', emoji: '🗃️' },
];

const resolveSection = (value: string): SettingsSection | null => {
  if (value === 'connections') {
    return 'imports';
  }
  const match = GROUPS.find((group) => group.section === value);
  if (!match) {
    return null;
  }

  return match.section;
};

const resolveHeader = (
  section: SettingsSection | null,
  t: TranslateFunction,
) => {
  if (!section) {
    return {
      title: t('settings.title'),
      subtitle: t('settings.subtitle'),
    };
  }

  return {
    title: t(`settings.groups.${section}.title`),
    subtitle: t(`settings.groups.${section}.description`),
  };
};

const SettingsContent = ({
  section,
  data,
}: {
  section: SettingsSection | null;
  data: SettingsData;
}) => {
  if (null === section) {
    return <SettingsIndex />;
  } else if ('account' === section) {
    return <AccountSettings data={data} />;
  } else if ('preferences' === section) {
    return <PreferencesSettings data={data} />;
  } else if ('notifications' === section) {
    return <NotificationsSettings data={data} />;
  } else if ('imports' === section) {
    return <ImportsSection />;
  } else {
    return <DataSettings data={data} />;
  }
};

const SettingsIndex = () => {
  const { t } = useTranslation();

  return (
    <div className="space-y-8">
      <nav
        className="surface-card-flush divide-y divide-border/40"
        aria-label={t('settings.title')}
      >
        {GROUPS.map((group) => (
          <GroupLink key={group.section} group={group} />
        ))}
      </nav>
      <AboutSection />
    </div>
  );
};

const GroupLink = ({ group }: { group: Group }) => {
  const { t } = useTranslation();

  return (
    <Link
      to={`/settings/${group.section}`}
      viewTransition
      className="group flex min-h-20 items-center gap-[min(0.875rem,16px)] px-4 py-3.5 transition-colors hover:bg-accent/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
    >
      <ObjectTile
        emoji={group.emoji}
        className="h-[min(2.5rem,44px)] w-[min(2.5rem,44px)]"
      />
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-semibold">
          {t(`settings.groups.${group.section}.title`)}
        </span>
        <span className="mt-0.5 block text-xs leading-snug text-muted-foreground">
          {t(`settings.groups.${group.section}.description`)}
        </span>
      </span>
      <ChevronRight
        className="size-[min(1rem,18px)] shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5"
        aria-hidden="true"
      />
    </Link>
  );
};

const AccountSettings = ({ data }: { data: SettingsData }) => {
  const { t } = useTranslation();

  return (
    <div className="space-y-8">
      <ProfileSection
        email={getEmailOrUndefined(data.auth.session)}
        onSignOut={data.handlers.handleSignOut}
        t={t}
      />
      <BillingSection />
    </div>
  );
};

const PreferencesSettings = ({ data }: { data: SettingsData }) => {
  const { t } = useTranslation();

  return (
    <div className="space-y-8">
      <AppearanceSection
        theme={data.handlers.theme}
        accent={data.handlers.accent}
        isHapticsSupported={data.handlers.isHapticsSupported}
        areHapticsEnabled={data.handlers.areHapticsEnabled}
        onThemeSelect={data.handlers.handleThemeSelect}
        onAccentSelect={data.handlers.handleAccentSelect}
        onHapticsToggle={data.handlers.handleHapticsToggle}
        t={t}
      />
      <LanguageSection />
      <CurrencySection />
    </div>
  );
};

const NotificationsSettings = ({ data }: { data: SettingsData }) => {
  const { t } = useTranslation();

  return (
    <div className="space-y-8">
      <OnDemandData domain="notifications">
        <NotificationsSection
          pushState={data.push.state}
          dailyReminderHour={data.config.dailyReminderHour}
          notificationPreferences={data.config.notificationPreferences}
          onPushSubscribe={data.push.subscribe}
          onPushUnsubscribe={data.push.unsubscribe}
          onDailyReminderToggle={data.handlers.handleDailyReminderToggle}
          onDailyReminderTimeChange={
            data.handlers.handleDailyReminderTimeChange
          }
          onPreferenceToggle={data.handlers.handlePreferenceToggle}
          t={t}
        />
      </OnDemandData>
      <SecuritySection />
    </div>
  );
};

const DataSettings = ({ data }: { data: SettingsData }) => {
  const { t } = useTranslation();

  return (
    <div className="space-y-8">
      <DataManagementSection
        onConfirmDelete={data.handlers.handleConfirmDelete}
        isDeleting={data.handlers.isDeleting}
        t={t}
      />
    </div>
  );
};

const getEmailOrUndefined = (
  session: SettingsData['auth']['session'],
): string | undefined => {
  if (null === session) {
    return undefined;
  } else {
    return session.user.email;
  }
};
