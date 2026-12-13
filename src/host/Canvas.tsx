import { useRef, useLayoutEffect } from "preact/hooks";
export function Canvas({ id, canvas }: { id: string; canvas: HTMLCanvasElement }) {
  const container = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    container.current!.replaceChildren(canvas);
    return () => canvas.remove();
  }, [canvas]);
  return <div id={id} ref={container} />;
}
