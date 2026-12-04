import {
  formatDeadline,
  formatPrice,
  formatTime,
  type DoorsInfo,
} from './event/facts'
import { type } from './type/type'

/**
 * Doors and entry. Shown on the event ticket; an MDX file can also place it
 * anywhere in its write-up: `<RenderDoors timeDoors='23' price='12' />`.
 */
export default function RenderDoors({ timeDoors, price, before }: DoorsInfo) {
  const entry = formatPrice(price)
  const early = before && formatPrice(before.priceBefore)
  const deadline = before && formatDeadline(before.timeBefore)

  return (
    <dl className='not-prose flex flex-wrap gap-x-6 gap-y-2'>
      <div>
        <dt className={type.meta}>Doors</dt>
        <dd className='font-mono text-lg font-medium tabular-nums leading-7 tracking-tight'>
          {formatTime(timeDoors)}
        </dd>
      </div>
      <div className='min-w-0'>
        <dt className={type.meta}>Entry</dt>
        <dd className='flex flex-wrap items-baseline gap-x-2'>
          <span
            className={
              entry.numeric
                ? 'font-mono text-lg font-medium tabular-nums leading-7 tracking-tight'
                : 'text-[15px] font-semibold leading-7'
            }
          >
            {entry.label}
          </span>
          {before && early && deadline && (
            <span className={type.meta}>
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
