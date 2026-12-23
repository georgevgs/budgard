import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import Bug from 'lucide-react/dist/esm/icons/bug';
import MessageSquare from 'lucide-react/dist/esm/icons/message-square';
import { Button } from '@/common/ui/button';
import { SurfaceCard } from '@/common/components/common/SurfaceCard';
import { FeedbackDialog } from '@/pages/settings/components/FeedbackDialog';
import type { FeedbackKind } from '@/common/api/feedbackService';

export const FeedbackSection = () => {
  const { t } = useTranslation();
  const [kind, setKind] = useState<FeedbackKind | null>(null);

  return (
    <section className="space-y-2">
      <p className="tile-label">{t('settings.feedback.title')}</p>
      <SurfaceCard>
        <div className="space-y-4 p-4">
          <p className="text-sm leading-relaxed text-muted-foreground">
            {t('settings.feedback.description')}
          </p>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <Button
              type="button"
              variant="secondary"
              className="h-auto min-h-12 rounded-[1.5rem] bg-background whitespace-normal hover:bg-background/70"
              onClick={() => setKind('feedback')}
            >
              <MessageSquare className="h-4 w-4" />
              {t('settings.feedback.sendFeedback')}
            </Button>
            <Button
              type="button"
              variant="secondary"
              className="h-auto min-h-12 rounded-[1.5rem] bg-background whitespace-normal hover:bg-background/70"
              onClick={() => setKind('bug')}
            >
              <Bug className="h-4 w-4" />
              {t('settings.feedback.reportProblem')}
            </Button>
          </div>
        </div>
      </SurfaceCard>
      {renderDialog(kind, () => setKind(null))}
    </section>
  );
};

const renderDialog = (kind: FeedbackKind | null, onClose: () => void) => {
  if (!kind) {
    return null;
  }

  return <FeedbackDialog open kind={kind} onClose={onClose} />;
};
