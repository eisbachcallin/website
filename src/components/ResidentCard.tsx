import { Resident } from '@/config/residents'
import Image from 'next/image'

interface ResidentCardProps {
  resident: Resident
}

// Card width = one masonry column inside <Page>, minus the card's padding and borders.
const avatarSizes =
  '(min-width: 1280px) 362px, (min-width: 1024px) calc(33.3vw - 65px), (min-width: 640px) calc(50vw - 70px), calc(100vw - 60px)'

const bouncy =
  'transition-transform duration-500 ease-[cubic-bezier(0.34,1.56,0.64,1)] motion-reduce:transition-none'

const ResidentCard = ({ resident }: ResidentCardProps) => {
  return (
    <article
      // Event pages link here (/about#Miso); the html scroll-padding-top in
      // globals.css already clears the floating header, so no scroll-mt here.
      id={resident.name}
      className='group mb-4 break-inside-avoid rounded-3xl border border-ink/10 bg-surface p-3 sm:mb-5 sm:p-4'
    >
      {resident.caricature ? (
        // Black line art on a sharp frame; panel and drawing tip opposite ways on hover.
        <div
          className={`aspect-square border border-frame bg-surface motion-safe:group-hover:-rotate-1 ${bouncy}`}
        >
          <Image
            width={600}
            height={600}
            src={resident.caricature}
            alt={resident.caricatureAlt ?? resident.name}
            className={`size-full p-1 motion-safe:group-hover:rotate-[2.5deg] motion-safe:group-hover:scale-[1.04] dark:invert ${bouncy}`}
          />
        </div>
      ) : (
        resident.avatar && (
          <Image
            width={640}
            height={640}
            sizes={avatarSizes}
            src={resident.avatar}
            alt={resident.name}
            className={`aspect-square w-full border border-frame object-cover motion-safe:group-hover:-rotate-2 motion-safe:group-hover:scale-[1.02] ${bouncy}`}
          />
        )
      )}

      <div className='px-1 pb-1 pt-4 sm:px-2'>
        <h3 className='text-xl font-semibold tracking-tight sm:text-2xl'>
          {resident.name}
        </h3>
        <p className='mt-2 text-base leading-relaxed text-ink/85'>
          {resident.description}
        </p>

        {resident.links && resident.links.length > 0 && (
          <ul className='mt-4 flex flex-wrap gap-2'>
            {resident.links.map((link) => (
              <li key={link.url}>
                <a
                  href={link.url}
                  target='_blank'
                  rel='noopener noreferrer'
                  className='group/pill inline-flex items-center gap-1.5 rounded-full border border-ink/15 px-4 py-2 text-sm font-medium transition-colors hover:bg-ink/[0.06] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent'
                >
                  {link.platform}
                  <span
                    aria-hidden
                    className='text-accent transition-transform duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)] group-hover/pill:-translate-y-0.5 group-hover/pill:translate-x-0.5'
                  >
                    ↗
                  </span>
                </a>
              </li>
            ))}
          </ul>
        )}
      </div>
    </article>
  )
}

export default ResidentCard
