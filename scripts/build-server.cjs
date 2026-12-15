const { execSync } = require('child_process');

if (process.env.VERCEL || process.env.VERCEL_ENV) {
  console.log('Skipping dist/server.cjs bundle on Vercel (uses api/* serverless functions).');
  process.exit(0);
}

execSync(
  'esbuild server.ts --bundle --platform=node --format=cjs --packages=external --outfile=dist/server.cjs --define:__IS_PRODUCTION_BUILD__=true',
  { stdio: 'inherit' }
);
