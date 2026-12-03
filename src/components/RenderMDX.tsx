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

const components: MDXComponents = {
  Image,
  RenderArtists,
  RenderLinks,
  RenderLocation,
  RenderDoors,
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

// Event write-ups, set small for the info column: every `##` section opens
// with a hairline and a quiet label.
const prose = [
  'mdx prose prose-sm mt-5 max-w-none',
  // Headings: sentence case, tight, ink.
  'prose-headings:font-semibold prose-headings:tracking-tight prose-headings:text-ink',
  'prose-h2:clear-both prose-h2:mb-2.5 prose-h2:mt-5 prose-h2:border-t prose-h2:border-ink/10 prose-h2:pt-4 prose-h2:text-[13px] prose-h2:tracking-normal prose-h2:text-muted',
  // VJ, MC: a small label in front of the name, like credits on a flyer.
  'prose-h3:float-left prose-h3:clear-left prose-h3:mb-0 prose-h3:mr-3 prose-h3:mt-2.5 prose-h3:min-w-6 prose-h3:pt-[5px] prose-h3:text-xs prose-h3:font-medium prose-h3:leading-4 prose-h3:tracking-normal prose-h3:text-muted',
  '[&_h3+ul]:mt-2.5 [&_h3+ul]:flow-root',
  // Body copy.
  'prose-p:my-2.5 prose-p:leading-relaxed prose-strong:font-semibold',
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
