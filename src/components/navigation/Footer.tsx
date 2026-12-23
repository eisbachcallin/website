import Link from 'next/link'

const links = [
  { name: 'Instagram', href: 'https://www.instagram.com/eisbachcallin/' },
  { name: 'Mixcloud', href: 'https://www.mixcloud.com/eisbachcallin/' },
  { name: 'Email', href: 'mailto:mail@eisbachcallin.com' },
]

export default function Footer() {
  return (
    // Bottom padding keeps the last line clear of the column of round buttons
    // fixed bottom left (Header.tsx; its top is 150px up).
    <footer className='px-4 pb-[calc(10rem+env(safe-area-inset-bottom))] pt-16 sm:px-6'>
      <div className='mx-auto flex max-w-7xl flex-col gap-4 border-t border-ink/10 pt-6 text-sm text-muted sm:flex-row sm:items-center sm:justify-between'>
        <p>
          <span className='font-semibold text-ink'>Eisbach Callin</span> · don’t
          act like a clown, dance like one
        </p>
        <ul className='flex flex-wrap gap-x-5 gap-y-2'>
          {links.map((link) => (
            <li key={link.name}>
              <Link
                href={link.href}
                className='transition-colors hover:text-accent'
                {...(link.href.startsWith('http')
                  ? { target: '_blank', rel: 'noopener noreferrer' }
                  : {})}
              >
                {link.name}
                {link.href.startsWith('http') && <span aria-hidden> ↗</span>}
              </Link>
            </li>
          ))}
          <li className='font-mono text-xs leading-5'>
            ©2010–{new Date().getFullYear()}
          </li>
        </ul>
      </div>
    </footer>
  )
}
