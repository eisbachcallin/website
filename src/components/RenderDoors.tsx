import React from 'react'

interface DoorsProps {
  timeDoors: string
  price: string
  before?: {
    timeBefore: string
    priceBefore: string
  }
}

// Same size as the date chip in EventHero: static info chips are px-3 py-1, link pills px-4 py-2.
const chip = 'inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-sm'

const RenderDoors: React.FC<DoorsProps> = ({ timeDoors, price, before }) => {
  const priceLabel = price.trim()
  const isNumericPrice = !isNaN(Number(priceLabel))

  return (
    <div className='not-prose flex flex-wrap items-center gap-2'>
      <span className={`${chip} border border-ink/15`}>
        Doors <span className='font-mono tabular-nums'>{timeDoors}h</span>
      </span>
      <span className={`${chip} bg-ink font-semibold text-paper`}>
        {isNumericPrice ? (
          <span className='font-mono tabular-nums'>{priceLabel}€</span>
        ) : (
          priceLabel
        )}
      </span>
      {before && (
        <span className={`${chip} border border-ink/15`}>
          <span className='font-mono tabular-nums'>{before.priceBefore}€</span>{' '}
          before{' '}
          <span className='font-mono tabular-nums'>{before.timeBefore}h</span>
        </span>
      )}
    </div>
  )
}

export default RenderDoors
