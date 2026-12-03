import type { Resident } from '@/config/residents'
import clsx from 'clsx'
import { LinkChips, NameArt, StatBars, pad2 } from './parts'
import styles from './select.module.css'

/**
 * Every resident at once, in the select's dress: what the window shows
 * without WebGL 2. The select also keeps a copy for screen readers
 * (`hiddenCopy`), so each name, bio and link can be read without turning
 * the ring. Event pages link to a resident by name (/about#Miso): here each
 * card carries that id; the select keeps its own.
 */
export default function ResidentList({
  residents,
  hiddenCopy = false,
}: {
  residents: Resident[]
  hiddenCopy?: boolean
}) {
  if (hiddenCopy) {
    return (
      <div className='sr-only'>
        <h3>All residents</h3>
        <ul>
          {residents.map((resident) => (
            <li key={resident.id}>
              <h4>
                {resident.name}
                {resident.aka && `, aka ${resident.aka}`}
              </h4>
              <p>{resident.role}</p>
              <ul>
                {resident.stats.map((stat) => (
                  <li key={stat.label}>
                    {stat.label.toLowerCase()}: {stat.value} out of 10
                  </li>
                ))}
              </ul>
              <p>{resident.description}</p>
              <LinkChips links={resident.links} hidden />
            </li>
          ))}
        </ul>
      </div>
    )
  }

  return (
    <div className={clsx(styles.select, styles.well)}>
      <div className='h-full overflow-y-auto bg-[#1b0644] p-3 text-white md:max-h-none'>
        <p className={clsx(styles.tech, styles.eyebrow, 'text-[11px]')}>
          ▶ 1P · The residents
        </p>
        <ul className='mt-3 grid gap-3 [grid-template-columns:repeat(auto-fill,minmax(260px,1fr))]'>
          {residents.map((resident, i) => (
            <li
              key={resident.id}
              id={resident.name}
              className={clsx(styles.well, 'flex flex-col')}
            >
              <div className='flex flex-1 flex-col bg-[#230a55]'>
                <div
                  className={clsx(
                    styles.strip,
                    'flex items-center justify-between px-3 py-1.5',
                  )}
                >
                  <span className={clsx(styles.stripLabel, 'text-[10.5px]')}>
                    Resident
                  </span>
                  <span
                    className={clsx(styles.num, 'text-[15px] leading-none')}
                  >
                    {pad2(i + 1)} - {pad2(residents.length)}
                  </span>
                </div>
                <div className='flex flex-1 flex-col gap-3 p-3.5'>
                  <div className='h-16 [container-type:size]'>
                    <h3 className='flex h-full items-end'>
                      <span className='sr-only'>{resident.name}</span>
                      <span aria-hidden>
                        <NameArt
                          id={resident.id}
                          name={resident.name}
                          max={40}
                          width={92}
                          height={84}
                        />
                      </span>
                    </h3>
                  </div>
                  {resident.aka && (
                    <p className={clsx(styles.tech, '-mt-1 text-[11px]')}>
                      aka {resident.aka}
                    </p>
                  )}
                  <p className='leading-tight'>
                    <span className={clsx(styles.tech, 'mr-2 text-[10.5px]')}>
                      Class
                    </span>
                    <span className='font-sans text-[13px] font-semibold'>
                      {resident.role}
                    </span>
                  </p>
                  <StatBars stats={resident.stats} animate={false} />
                  <p className='font-sans text-[14px] leading-relaxed text-white/90'>
                    {resident.description}
                  </p>
                  <div className='mt-auto'>
                    <LinkChips links={resident.links} />
                  </div>
                </div>
              </div>
            </li>
          ))}
        </ul>
      </div>
    </div>
  )
}
