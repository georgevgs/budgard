import { useTranslation } from 'react-i18next';
import { Button } from '@/common/ui/button';
import { SHEET_BUTTON } from '@/pages/plan/utils/sheetButton';

type SaveFooterProps = {
  isDisabled: boolean;
  onCancel: () => void;
};

const SaveFooter = ({ isDisabled, onCancel }: SaveFooterProps) => {
  const { t } = useTranslation();

  return (
    <>
      <Button
        type="button"
        variant="secondary"
        onClick={onCancel}
        className={SHEET_BUTTON}
      >
        {t('common.cancel')}
      </Button>
      <Button type="submit" disabled={isDisabled} className={SHEET_BUTTON}>
        {t('common.save')}
      </Button>
    </>
  );
};

export default SaveFooter;
