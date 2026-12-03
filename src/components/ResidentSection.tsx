import ResidentCard from '@/components/ResidentCard'
import { Resident } from '@/config/residents'

interface ResidentSectionProps {
  residents: Resident[]
  label: string
}

const ResidentSection = ({ residents, label }: ResidentSectionProps) => {
  return (
    <section
      id='residents'
      aria-labelledby='residents-heading'
      className='scroll-mt-28'
    >
      <div className='flex items-baseline gap-3'>
        <h2
          id='residents-heading'
          className='text-2xl font-semibold tracking-tight sm:text-3xl'
        >
          {label}
        </h2>
        <span className='font-mono text-sm tabular-nums text-muted'>
          {String(residents.length).padStart(2, '0')}
        </span>
      </div>

      {/* Bios differ a lot in length, so cards flow as a masonry of columns. */}
      <div className='mt-6 gap-4 sm:columns-2 sm:gap-5 lg:columns-3'>
        {residents.map((resident) => (
          <ResidentCard key={resident.name} resident={resident} />
        ))}
      </div>
    </section>
  )
}

export default ResidentSection
