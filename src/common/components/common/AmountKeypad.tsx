import { useTranslation } from 'react-i18next';
import Delete from 'lucide-react/dist/esm/icons/delete';
import { haptics } from '@/constants/haptics';
import type { UseAmountPadReturn } from '@/common/hooks/useAmountPad';

type AmountKeypadProps = {
  pad: UseAmountPadReturn;
};

const DIGITS = [1, 2, 3, 4, 5, 6, 7, 8, 9];

// A keypad rather than the OS keyboard: the numeric keyboard on iOS still
// carries a decimal key and a locale separator the user has to think about,
// and it eats half the screen so the category grid below never fits.
//
// Bare digits on the sheet, with a round press state, so the amount above is
// the loudest thing on screen rather than a grid of grey keys. The digits are
// the display face at 30px, well under the amount's 80px.
//
// It is named as a keypad rather than as "Amount" — the form's amount field
// carries that name, and two controls sharing one accessible name is
// ambiguous to a screen reader as well as to a test.
export const AmountKeypad = ({ pad }: AmountKeypadProps) => {
  const { t } = useTranslation();

  const press = (digit: number) => {
    haptics.selection();
    pad.press(digit);
  };

  return (
    <div
      className="grid grid-cols-3 gap-x-2 gap-y-1.5"
      role="group"
      aria-label={t('expenses.pad.label')}
    >
      {DIGITS.map((digit) => (
        <KeypadButton
          key={digit}
          label={String(digit)}
          onPress={() => press(digit)}
        />
      ))}
      <span aria-hidden="true" />
      <KeypadButton label="0" onPress={() => press(0)} />
      <KeypadButton
        label={t('expenses.pad.backspace')}
        onPress={() => {
          haptics.light();
          pad.backspace();
        }}
        hasIcon
      />
    </div>
  );
};

type KeypadButtonProps = {
  label: string;
  onPress: () => void;
  hasIcon?: boolean;
};

const KeypadButton = ({ label, onPress, hasIcon }: KeypadButtonProps) => {
  return (
    <button
      type="button"
      onClick={onPress}
      aria-label={label}
      className="flex min-h-[clamp(44px,7dvh,56px)] items-center justify-center rounded-full type-figure-sm text-[1.875rem] transition-colors active:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      {renderFace(label, hasIcon)}
    </button>
  );
};

const renderFace = (label: string, hasIcon: boolean | undefined) => {
  if (hasIcon) {
    return <Delete className="size-7" aria-hidden="true" />;
  } else {
    return label;
  }
};
