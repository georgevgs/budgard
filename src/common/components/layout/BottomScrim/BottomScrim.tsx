// The scroll edge under the dock, the mirror of the status-bar strip in
// index.css. A row passing behind the capsule fades into the page, so it reads
// as scrolling on rather than as clipped. It ends at the top of the dock: a
// taller fade washed out the content resting just above the tabs. Never takes
// a tap.
const BottomScrim = () => {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-x-0 bottom-0 z-40 h-[calc(var(--dock-bottom)+var(--dock-height))] bg-linear-to-t from-background/96 from-35% to-background/0"
    />
  );
};

export default BottomScrim;
