/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // The site's own controls take the bottom-left and the top corners.
  devIndicators: { position: 'bottom-right' },
  // The homepage re-renders hourly and reads the MDX files at runtime.
  outputFileTracingIncludes: {
    '/': ['./src/content/events/**/*'],
  },
  // Event pages read flyer sizes from /public only while prerendering; the
  // files themselves are served statically.
  outputFileTracingExcludes: {
    '/*': ['./public/**/*'],
  },
  async redirects() {
    return [
      // Old archive URL: past events are on the homepage wall.
      { source: '/past', destination: '/', permanent: true },
    ]
  },
}

module.exports = nextConfig
