import clsx from 'clsx'
import Image from 'next/image'
import {
  MDXRemote,
  type MDXComponents,
  type MDXRemoteOptions,
} from 'next-mdx-remote-client/rsc'
import rehypeAutolinkHeadings from 'rehype-autolink-headings'
import rehypeSlug from 'rehype-slug'
import remarkGfm from 'remark-gfm'
import RenderArtists from './RenderArtists'
import RenderDoors from './RenderDoors'
import RenderLinks from './RenderLinks'
import RenderLocation from './RenderLocation'
import { type } from './type/type'

const components: MDXComponents = {
  Image,
  RenderArtists,
  RenderLinks,
  RenderLocation,
  RenderDoors,
  // A `##` heading is a section label, the same as on the about and camp
  // pages: a hairline, then the small muted label.
  h2: ({ className, ...props }) => (
    <h2 className={clsx(type.sectionHeading, className)} {...props} />
  ),
}

const options: MDXRemoteOptions = {
  mdxOptions: {
    remarkPlugins: [remarkGfm],
    rehypePlugins: [
      rehypeSlug,
      [
        rehypeAutolinkHeadings,
        {
          behavior: 'append',
          properties: {
            className: ['anchor-link'],
            ariaHidden: true,
            tabIndex: -1,
          },
          content: {
            type: 'element',
            tagName: 'span',
            properties: { className: ['hashtag'] },
            children: [{ type: 'text', value: '#' }],
          },
        },
      ],
    ],
  },
  // Event files are trusted repo content: keep JSX expression props like
  // artists={[...]} working, but nothing in them needs import/export.
  disableImports: true,
  disableExports: true,
}

// Event write-ups, set small for the info column, in the values of the
// type system (type/type.tsx): body 14px in ink/85, the opening paragraph
// as the lead (15px), sections opened by their label (the h2 above).
const prose = [
  'mdx prose prose-sm mt-5 max-w-none',
  // VJ, MC: a small label in front of the name, like credits on a flyer.
  'prose-h3:float-left prose-h3:clear-left prose-h3:mb-0 prose-h3:mr-3 prose-h3:mt-2.5 prose-h3:min-w-6 prose-h3:pt-[5px] prose-h3:text-xs prose-h3:font-medium prose-h3:leading-4 prose-h3:tracking-normal prose-h3:text-muted',
  '[&_h3+ul]:mt-2.5 [&_h3+ul]:flow-root',
  // Body copy (type.body), the first paragraph as the lead (type.lead).
  'prose-p:my-2.5 prose-p:text-pretty prose-p:leading-relaxed prose-p:text-ink/85 prose-strong:font-semibold',
  '[&>p:first-child]:text-[15px]',
  'prose-blockquote:border-accent prose-blockquote:font-medium prose-blockquote:not-italic',
  '[&_blockquote_p]:before:content-none [&_blockquote_p]:after:content-none',
  // Inline links: wavy accent underline.
  'prose-a:font-medium prose-a:text-ink prose-a:decoration-accent/40 prose-a:decoration-wavy prose-a:underline-offset-4 hover:prose-a:decoration-accent',
  '[&_.anchor-link]:no-underline',
  // No gap above the first block; hide a trailing heading with nothing under it.
  '[&>:first-child]:mt-0 [&>h2:last-child]:hidden',
].join(' ')

export function RenderMdx({ source }: { source: string }) {
  return (
    <div className={prose}>
      <MDXRemote source={source} options={options} components={components} />
    </div>
  )
}
