import { useState } from 'react';
import { SurfaceCard } from '@/common/components/common/SurfaceCard';
import { Button } from '@/common/ui/button';
import { DeleteAccountDialog } from '@/pages/settings/components/DeleteAccountDialog';
import { useDataExport } from '@/pages/settings/hooks/useDataExport';
import Download from 'lucide-react/dist/esm/icons/download';
import Trash2 from 'lucide-react/dist/esm/icons/trash-2';
import type { TranslateFunction } from '@/constants/translate';

type DataManagementSectionProps = {
  onConfirmDelete: () => Promise<void>;
  isDeleting: boolean;
  t: TranslateFunction;
};

export const DataManagementSection = ({
  onConfirmDelete,
  isDeleting,
  t,
}: DataManagementSectionProps) => {
  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);
  const { isExporting, handleExport } = useDataExport();

  return (
    <section className="space-y-2">
      <p className="tile-label">{t('settings.data.title')}</p>
      <SurfaceCard>
        <div className="p-4 space-y-4">
          <div>
            <p className="text-sm text-muted-foreground mb-3">
              {t('settings.data.exportDescription')}
            </p>
            <Button
              variant="secondary"
              className="h-auto min-h-12 w-full rounded-[1.5rem] bg-background whitespace-normal hover:bg-background/70"
              onClick={handleExport}
              disabled={isExporting}
            >
              <Download className="h-4 w-4" />
              {renderExportLabel(isExporting, t)}
            </Button>
          </div>

          <div className="border-t border-border/50 pt-4">
            <p className="text-sm text-muted-foreground mb-3">
              {t('settings.data.deleteAccountDescription')}
            </p>
            <Button
              variant="destructive"
              className="h-auto min-h-12 w-full rounded-[1.5rem] whitespace-normal"
              onClick={() => setIsDeleteDialogOpen(true)}
            >
              <Trash2 className="h-4 w-4" />
              {t('settings.data.deleteAccount')}
            </Button>
          </div>
        </div>
      </SurfaceCard>

      <DeleteAccountDialog
        open={isDeleteDialogOpen}
        onOpenChange={setIsDeleteDialogOpen}
        onConfirmDelete={onConfirmDelete}
        isDeleting={isDeleting}
      />
    </section>
  );
};

const renderExportLabel = (isExporting: boolean, t: TranslateFunction) => {
  if (isExporting) {
    return t('settings.data.exporting');
  }

  return t('settings.data.exportButton');
};
