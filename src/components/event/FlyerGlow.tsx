import Image from 'next/image'

/**
 * Ambient light from the flyer: a tiny copy, blurred and saturated, glowing
 * behind the page. Fixed, so on wide screens it stays behind the sticky flyer.
 */
export default function FlyerGlow({ src }: { src: string }) {
  return (
    <div
      aria-hidden
      className='pointer-events-none fixed inset-0 -z-10 overflow-hidden'
    >
      <div className='absolute -inset-x-[25%] -top-[12%] h-[75%] opacity-60 blur-[70px] saturate-[1.8] [mask-image:radial-gradient(closest-side,#000_35%,transparent)] lg:-left-[12%] lg:right-auto lg:top-[-18%] lg:h-[136%] lg:w-[78%] lg:blur-[110px] dark:opacity-50'>
        <Image src={src} alt='' fill sizes='128px' className='object-cover' />
      </div>
    </div>
  )
}
