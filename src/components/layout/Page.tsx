import clsx from 'clsx'

/** Standard page frame: clears the floating header, centred, comfortable gutters. */
export default function Page({
  children,
  className,
}: {
  children: React.ReactNode
  className?: string
}) {
  return (
    <div
      className={clsx(
        'mx-auto w-full max-w-7xl px-4 pb-8 pt-24 sm:px-6 sm:pt-28',
        className,
      )}
    >
      {children}
    </div>
  )
}
