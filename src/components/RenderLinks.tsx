import React from 'react'

interface RenderLinksProps {
  links: Array<{
    title: string
    href: string
  }>
}

const RenderLinks: React.FC<RenderLinksProps> = ({ links }) => {
  return (
    <ul className='not-prose flex flex-wrap gap-1.5'>
      {links.map((link, i) => (
        <li key={i}>
          <a
            href={link.href}
            target='_blank'
            rel='noopener noreferrer'
            className='group inline-flex items-center gap-1 rounded-full border border-ink/15 px-3 py-1.5 text-xs font-medium transition-colors hover:bg-ink/[0.06] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent'
          >
            {link.title}
            <span
              aria-hidden
              className='text-accent transition-transform duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)] group-hover:-translate-y-0.5 group-hover:translate-x-0.5'
            >
              ↗
            </span>
          </a>
        </li>
      ))}
    </ul>
  )
}

export default RenderLinks
