import { ExternalArrow, pill } from './type/type'

interface RenderLinksProps {
  links: Array<{
    title: string
    href: string
  }>
}

/** A write-up's links, as small pills: `<RenderLinks links={[{ title, href }]} />` */
export default function RenderLinks({ links }: RenderLinksProps) {
  return (
    <ul className='not-prose flex flex-wrap gap-1.5'>
      {links.map((link, i) => (
        <li key={i}>
          <a
            href={link.href}
            target='_blank'
            rel='noopener noreferrer'
            className={pill({ size: 'sm' })}
          >
            {link.title}
            <ExternalArrow />
          </a>
        </li>
      ))}
    </ul>
  )
}
