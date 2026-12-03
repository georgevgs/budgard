import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/common/ui/button';
import { Input } from '@/common/ui/input';
import {
  DialogTitle,
  DialogHeader,
  DialogDescription,
} from '@/common/ui/dialog';
import { useTagOps } from '@/common/hooks/dataOps/useTagOps';
import type { Tag } from '@/types/Tag';
import type { TranslateFunction } from '@/constants/translate';

type TagRenameFormProps = {
  tag: Tag;
  onClose: () => void;
};

export const TagRenameForm = ({ tag, onClose }: TagRenameFormProps) => {
  const { t } = useTranslation();
  const { handleTagUpdate } = useTagOps();
  const [name, setName] = useState(tag.name);
  const [isSaving, setIsSaving] = useState(false);

  const trimmed = name.trim();
  const canSave =
    trimmed.length > 0 && trimmed.length <= 50 && trimmed !== tag.name;

  const handleSave = async () => {
    setIsSaving(true);
    try {
      await handleTagUpdate(tag.id, trimmed);
      onClose();

      return;
    } catch {
      // error toast handled by useTagOps
    }
    setIsSaving(false);
  };

  return (
    <div className="space-y-6 px-5 pb-[calc(1rem+env(safe-area-inset-bottom))] pt-4 sm:px-6 sm:pb-4">
      <DialogHeader className="px-10 sm:pl-0" data-draggable-area>
        <DialogTitle className="text-xl">{t('tags.renameTag')}</DialogTitle>
        <DialogDescription>{t('tags.renameDescription')}</DialogDescription>
      </DialogHeader>

      <Input
        value={name}
        onChange={(e) => setName(e.target.value)}
        maxLength={50}
        autoComplete="off"
        aria-label={t('tags.tagName')}
      />

      <div className="flex gap-3 justify-end pt-2">
        <Button
          type="button"
          variant="secondary"
          onClick={onClose}
          disabled={isSaving}
        >
          {t('common.cancel')}
        </Button>
        <Button
          type="button"
          onClick={handleSave}
          disabled={isSaving || !canSave}
        >
          {renderSaveLabel(isSaving, t)}
        </Button>
      </div>
    </div>
  );
};

const renderSaveLabel = (isSaving: boolean, t: TranslateFunction) => {
  if (isSaving) {
    return t('common.saving');
  }

  return t('common.save');
};
