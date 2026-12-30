/**
 * Runs in <head> before the first paint. It applies a saved "pause motion"
 * choice (html[data-motion="paused"], see src/lib/motion.ts) and decides
 * whether the intro plays: only with JS, once per browser session, never
 * when motion is paused or reduced, and never for automated browsers (so
 * screenshots and tests see the page). It marks
 * <html data-intro="play">, which un-hides the overlay and locks scrolling.
 * If the app never takes over (a failed bundle), it lets go after 6 s.
 */
const script = `(function(){try{var d=document.documentElement,k='ec-intro-seen',p=false;try{p=localStorage.getItem('ec-motion')==='paused'}catch(e){}if(p)d.setAttribute('data-motion','paused');if(p||navigator.webdriver||sessionStorage.getItem(k)||matchMedia('(prefers-reduced-motion: reduce)').matches)return;sessionStorage.setItem(k,'1');d.setAttribute('data-intro','play');window.__ecIntro=1;setTimeout(function(){if(window.__ecIntro===1){window.__ecIntro=0;d.removeAttribute('data-intro')}},6000)}catch(e){}})()`

export default function IntroScript() {
  return <script dangerouslySetInnerHTML={{ __html: script }} />
}
