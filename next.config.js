/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // The homepage re-renders hourly to pick the next event, reading the MDX
  // files at runtime, so ship them with the server bundle.
  outputFileTracingIncludes: {
    '/': ['./src/content/events/**/*'],
  },
  // The event page reads flyer sizes from /public while prerendering; the files
  // are served statically, so keep them out of the server bundles.
  outputFileTracingExcludes: {
    '/*': ['./public/**/*'],
  },
  async redirects() {
    return [
      // Past events live in the gallery now ("by date" lines them all up).
      { source: '/past', destination: '/', permanent: true },
    ]
  },
}

module.exports = nextConfig
