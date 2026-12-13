import { useState } from 'react';
import type { ChangeEvent, DragEvent } from 'react';
import { useTranslation } from 'react-i18next';
import Upload from 'lucide-react/dist/esm/icons/upload';
import { Button } from '@/common/ui/button';
import { cn } from '@/constants/utils';

type UploadStepProps = {
  onFile: (file: File) => void;
};

const UploadStep = ({ onFile }: UploadStepProps) => {
  const { t } = useTranslation();
  const [isDragging, setIsDragging] = useState(false);

  const handleFiles = (files: FileList | null) => {
    if (null !== files && 0 < files.length) {
      onFile(files[0]);
    }
  };

  const handleDragOver = (event: DragEvent) => {
    event.preventDefault();
    setIsDragging(true);
  };

  const handleDrop = (event: DragEvent) => {
    event.preventDefault();
    setIsDragging(false);
    handleFiles(event.dataTransfer.files);
  };

  const handleFileInput = (event: ChangeEvent<HTMLInputElement>) => {
    handleFiles(event.target.files);
  };

  return (
    <div
      className={cn(
        'border-2 border-dashed rounded-lg p-6 sm:p-8 text-center transition-colors mb-4',
        getDropZoneClassName(isDragging),
      )}
      onDragOver={handleDragOver}
      onDragLeave={() => setIsDragging(false)}
      onDrop={handleDrop}
    >
      <Upload className="h-10 w-10 mx-auto mb-4 text-muted-foreground" />
      <p className="text-sm text-muted-foreground mb-2">
        {t('import.dropzone')}
      </p>
      <p className="text-xs text-muted-foreground mb-4">
        {t('import.formatHint')}
      </p>
      <label>
        <input
          type="file"
          accept=".csv,.ofx,.qfx,.qif"
          onChange={handleFileInput}
          className="hidden"
        />
        <Button variant="secondary" asChild>
          <span>{t('import.selectFile')}</span>
        </Button>
      </label>
    </div>
  );
};

export default UploadStep;

const getDropZoneClassName = (isDragging: boolean): string => {
  if (isDragging) {
    return 'border-primary-ink bg-muted/40';
  } else {
    return 'border-muted-foreground/25';
  }
};
