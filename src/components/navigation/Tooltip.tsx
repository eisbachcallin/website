/**
 * The little label beside a round control, shown on hover (mouse) or keyboard
 * focus. Put it inside a `group relative` button; it is visual only, the
 * button carries its own aria-label.
 */
export default function Tooltip({ children }: { children: React.ReactNode }) {
  return (
    <span
      aria-hidden
      className='pointer-events-none absolute left-full top-1/2 ml-2.5 -translate-x-1 -translate-y-1/2 whitespace-nowrap rounded-full bg-ink px-2.5 py-1 text-xs font-medium text-paper opacity-0 shadow-[0_6px_20px_-8px_rgb(0_0_0/0.4)] transition-[opacity,transform] duration-200 group-focus-visible:translate-x-0 group-focus-visible:opacity-100 motion-reduce:transition-none [@media(hover:hover)]:group-hover:translate-x-0 [@media(hover:hover)]:group-hover:opacity-100'
    >
      {children}
    </span>
  )
}
