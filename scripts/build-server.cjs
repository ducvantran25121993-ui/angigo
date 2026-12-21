const esbuild = require('esbuild');

if (process.env.VERCEL || process.env.VERCEL_ENV) {
  console.log('Skipping dist/server.cjs bundle on Vercel (uses api/* serverless functions).');
  process.exit(0);
}

const result = esbuild.buildSync({
  entryPoints: ['server.ts'],
  bundle: true,
  platform: 'node',
  format: 'cjs',
  packages: 'external',
  outfile: 'dist/server.cjs',
  define: {
    __IS_PRODUCTION_BUILD__: 'true',
  },
  logLevel: 'info',
});

if (result.errors && result.errors.length > 0) {
  process.exit(1);
}
