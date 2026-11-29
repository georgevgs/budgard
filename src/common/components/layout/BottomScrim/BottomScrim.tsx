// The scroll edge under the dock, the mirror of the status-bar strip in
// index.css. Content fades into the page before it reaches the capsule, so a
// row half under the dock reads as scrolling on rather than as clipped. Solid for the bottom third, then a
// fade to nothing. Never takes a tap.
const BottomScrim = () => {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-x-0 bottom-0 z-40 h-[150px] bg-linear-to-t from-background/96 from-35% to-background/0"
    />
  );
};

export default BottomScrim;
