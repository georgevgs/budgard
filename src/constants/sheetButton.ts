// Footer buttons of a sheet, they wrap instead of cutting a label.
export const SHEET_BUTTON =
  'h-auto min-h-12 min-w-fit flex-[1_1_8rem] rounded-[1.5rem] py-2 leading-snug whitespace-normal sm:min-h-10 sm:flex-none';

// The stacked buttons of a confirmation, the same shape and the same quiet
// Cancel as a sheet footer.
export const ALERT_BUTTON =
  'h-auto min-h-12 rounded-[1.5rem] py-2 leading-snug whitespace-normal';
export const ALERT_CANCEL = `${ALERT_BUTTON} border-0 bg-secondary shadow-none hover:bg-secondary/80`;
export const ALERT_DESTRUCTIVE = `${ALERT_BUTTON} bg-destructive text-destructive-foreground hover:bg-destructive/90`;
