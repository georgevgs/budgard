// The grab handle of a bottom sheet that keeps the dialog's own padding. It
// sits inside that padding, the same place the alert dialog draws its own.
const SheetHandle = () => {
  return (
    <div
      className="-mt-3 mb-1 flex shrink-0 justify-center sm:hidden"
      data-drag-handle
    >
      <div className="h-1.5 w-12 rounded-full bg-muted-foreground/20" />
    </div>
  );
};

export default SheetHandle;
