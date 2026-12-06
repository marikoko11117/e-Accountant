import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { writeAndroidProjectToDisk } from '../server/androidProject';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

async function main() {
  const mobileDistDir = path.join(ROOT, 'dist-mobile');
  const distDir = path.join(ROOT, 'dist');
  const publicDir = path.join(ROOT, 'public');
  const wrapperDir = path.join(ROOT, 'android-template', 'wrapper');

  const sourceDir = fs.existsSync(path.join(mobileDistDir, 'index.html'))
    ? mobileDistDir
    : fs.existsSync(path.join(distDir, 'index.html'))
    ? distDir
    : publicDir;

  await writeAndroidProjectToDisk(ROOT, {
    packageId: 'com.eaccountant.app',
    appName: 'e-Accountant',
    mobileDistDir: sourceDir,
    publicDir,
    wrapperDir,
  });

  console.log(`Prepared Android API 36 project at ${path.join(ROOT, 'android')} from ${sourceDir}`);
}

main().catch((err) => {
  console.error('Failed preparing Android project:', err);
  process.exit(1);
});
