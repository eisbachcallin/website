import {
  formatDeadline,
  formatPrice,
  formatTime,
  type DoorsInfo,
} from './event/facts'

/**
 * Doors and entry. Shown on the event ticket; an MDX file can also place it
 * anywhere in its write-up: `<RenderDoors timeDoors='23' price='12' />`.
 */
export default function RenderDoors({ timeDoors, price, before }: DoorsInfo) {
  const entry = formatPrice(price)
  const early = before && formatPrice(before.priceBefore)
  const deadline = before && formatDeadline(before.timeBefore)

  return (
    <dl className='not-prose flex flex-wrap gap-x-8 gap-y-3'>
      <div>
        <dt className='text-sm text-muted'>Doors</dt>
        <dd className='mt-0.5 font-mono text-2xl font-medium tabular-nums tracking-tight'>
          {formatTime(timeDoors)}
        </dd>
      </div>
      <div className='min-w-0'>
        <dt className='text-sm text-muted'>Entry</dt>
        <dd className='mt-0.5 flex flex-wrap items-baseline gap-x-2.5'>
          <span
            className={
              entry.numeric
                ? 'font-mono text-2xl font-medium tabular-nums tracking-tight'
                : 'text-lg font-semibold leading-8'
            }
          >
            {entry.label}
          </span>
          {before && early && deadline && (
            <span className='text-sm text-muted'>
              <span
                className={early.numeric ? 'font-mono tabular-nums' : undefined}
              >
                {early.label}
              </span>{' '}
              before{' '}
              {deadline === 'midnight' ? (
                deadline
              ) : (
                <span className='font-mono tabular-nums'>{deadline}</span>
              )}
            </span>
          )}
        </dd>
      </div>
    </dl>
  )
}
