import express from 'express';
import path from 'path';
import fs from 'fs';
import fsp from 'fs/promises';
import crypto from 'crypto';
import { fileURLToPath } from 'url';
import JSZip from 'jszip';
import { GoogleGenAI, Type } from '@google/genai';
import { addDirectoryToZip, buildAndroidProjectZip } from './server/androidProject.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
// Public URL of the deployed web app (used for the TWA manifest / APK kit).
// Set APP_PUBLIC_URL in your environment; the fallback is only a placeholder.
const DEFAULT_SHARED_URL = (process.env.APP_PUBLIC_URL || `http://localhost:${PORT}`).replace(/\/$/, '');

// Gemini model is configurable so a bad/retired model name is a config change, not a code change.
const GEMINI_MODEL = process.env.GEMINI_MODEL || 'gemini-4-hydrogen';

// ---- AI endpoint abuse protection -----------------------------------------
const AI_RATE_LIMIT_PER_MIN = Number(process.env.AI_RATE_LIMIT_PER_MIN || 10);
const AI_DAILY_LIMIT = Number(process.env.AI_DAILY_LIMIT || 500);
const AI_MAX_BODY = process.env.AI_MAX_BODY || '8mb';
const ALLOWED_UPLOAD_MIME = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/heic',
  'application/pdf',
]);
const EXTRA_ALLOWED_ORIGINS = (process.env.ALLOWED_ORIGINS || '')
  .split(',')
  .map((o) => o.trim())
  .filter(Boolean);

const rateBuckets = new Map<string, { count: number; resetAt: number }>();
let dailyCount = 0;
let dailyResetAt = Date.now() + 24 * 60 * 60 * 1000;

function aiGuard(req: express.Request, res: express.Response, next: express.NextFunction) {
  // 1) Origin check: browsers always send Origin on cross-site POSTs.
  const origin = req.get('origin');
  if (origin) {
    const host = req.get('host');
    let originHost = '';
    try {
      originHost = new URL(origin).host;
    } catch {
      return res.status(403).json({ error: 'Origin not allowed.' });
    }
    const sameOrigin = originHost === host;
    const allowed = EXTRA_ALLOWED_ORIGINS.includes(origin) || ['https://localhost', 'capacitor://localhost'].includes(origin);
    if (!sameOrigin && !allowed) {
      return res.status(403).json({ error: 'Origin not allowed.' });
    }
  }

  // 2) Per-IP rate limit.
  const now = Date.now();
  const ip = req.ip || 'unknown';
  const bucket = rateBuckets.get(ip);
  if (!bucket || bucket.resetAt <= now) {
    rateBuckets.set(ip, { count: 1, resetAt: now + 60_000 });
  } else if (bucket.count >= AI_RATE_LIMIT_PER_MIN) {
    res.setHeader('Retry-After', String(Math.ceil((bucket.resetAt - now) / 1000)));
    return res.status(429).json({ error: 'Too many scan requests. Please wait a minute and try again.' });
  } else {
    bucket.count += 1;
  }
  if (rateBuckets.size > 5000) {
    for (const [key, b] of rateBuckets) if (b.resetAt <= now) rateBuckets.delete(key);
  }

  // 3) Global daily cap protects the API key from runaway spend.
  if (now >= dailyResetAt) {
    dailyCount = 0;
    dailyResetAt = now + 24 * 60 * 60 * 1000;
  }
  if (dailyCount >= AI_DAILY_LIMIT) {
    return res.status(429).json({ error: 'Daily AI scan limit reached. Try again tomorrow.' });
  }
  dailyCount += 1;
  next();
}

interface ScanAccountInput {
  id: string;
  code: string;
  name: string;
  type: string;
  normalBalance: string;
}

interface ScanCoaRuleInput {
  keyword: string;
  debitAccountCode: string;
  creditAccountCode: string;
  defaultMemo?: string;
}

function getAiClient() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'your_gemini_api_key_here') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function parseDataUrl(dataUrl: string): { mimeType: string; data: string } | null {
  const match = dataUrl.match(/^data:([^;]+);base64,(.+)$/);
  if (!match) return null;
  return {
    mimeType: match[1],
    data: match[2],
  };
}

async function startServer() {
  const app = express();
  if (process.env.K_SERVICE || process.env.TRUST_PROXY === 'true') {
    app.set('trust proxy', 1); // real client IPs behind Cloud Run / a reverse proxy
  }
  app.disable('x-powered-by');

  // Health & capability endpoint
  app.get('/api/health', (_req, res) => {
    const apiKey = process.env.GEMINI_API_KEY;
    res.json({
      ok: true,
      aiConfigured: Boolean(apiKey && apiKey !== 'your_gemini_api_key_here'),
      model: GEMINI_MODEL,
    });
  });

  // Multimodal receipt, invoice, and bank slip extraction + COA debit/credit prediction
  // CORS for the AI route so a separately hosted web client (e.g. Firebase Hosting) can call this server.
  // Only same-site, configured ALLOWED_ORIGINS and the Android shells are allowed; everything else gets no CORS headers.
  app.use('/api/ai', (req, res, next) => {
    const origin = req.get('origin');
    const allowedShell = ['https://localhost', 'capacitor://localhost'];
    if (origin && (EXTRA_ALLOWED_ORIGINS.includes(origin) || allowedShell.includes(origin))) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
      res.setHeader('Access-Control-Max-Age', '600');
    }
    if (req.method === 'OPTIONS') return res.sendStatus(204);
    next();
  });

  app.post('/api/ai/scan-document', aiGuard, express.json({ limit: AI_MAX_BODY }), async (req, res) => {
    try {
      const {
        fileDataUrl,
        rawText,
        accounts = [],
        coaRules = [],
      } = req.body as {
        fileDataUrl?: string;
        rawText?: string;
        accounts?: ScanAccountInput[];
        coaRules?: ScanCoaRuleInput[];
      };

      if (!fileDataUrl && (!rawText || !rawText.trim())) {
        return res.status(400).json({
          error: 'Provide either a receipt/invoice image/PDF or transaction text to analyze.',
        });
      }

      if (rawText && rawText.length > 20_000) {
        return res.status(400).json({ error: 'Transaction text is too long (max 20,000 characters).' });
      }
      if (!Array.isArray(accounts) || !Array.isArray(coaRules)) {
        return res.status(400).json({ error: 'Invalid accounts or rules payload.' });
      }
      if (fileDataUrl) {
        const probe = parseDataUrl(fileDataUrl);
        if (!probe || !ALLOWED_UPLOAD_MIME.has(probe.mimeType)) {
          return res.status(400).json({ error: 'Unsupported file type. Upload a JPG, PNG, WebP, HEIC or PDF.' });
        }
      }

      const ai = getAiClient();
      if (!ai) {
        return res.status(503).json({
          error:
            'Gemini API key is not configured on the server yet. Add GEMINI_API_KEY in Settings > Secrets to enable live AI receipt extraction.',
        });
      }

      const accountCatalog = accounts
        .slice(0, 60)
        .map((a) => `${a.code} | ${a.name} (${a.type}, normal: ${a.normalBalance})`)
        .join('\n');

      const rulesCatalog =
        coaRules.length > 0
          ? coaRules
              .slice(0, 30)
              .map(
                (r) =>
                  `If matches "${r.keyword}" -> Debit ${r.debitAccountCode}, Credit ${r.creditAccountCode}`
              )
              .join('\n')
          : 'None';

      const promptText = `You are a senior CPA and double-entry bookkeeper assisting a small-business owner.
Analyze the provided receipt, invoice, bank slip, or raw transaction note.
Extract the structured financial fields and predict the exact Debit and Credit accounts from the Chart of Accounts below.

Chart of Accounts (Code | Name (Type, Normal Balance)):
${accountCatalog || '1010 Operating Cash, 2010 Accounts Payable, 4010 Service Revenue, 5070 Office Supplies'}

Custom COA Prediction Rules to prioritize if applicable:
${rulesCatalog}

${rawText ? `User-provided transaction note / OCR text:\n${rawText}\n` : ''}

Instructions:
1. Extract vendorName, documentType (e.g. Official Receipt, Sales Invoice, Bank Slip), entryDate (YYYY-MM-DD, default today ${new Date().toISOString().slice(0, 10)} if unclear), referenceNumber (invoice/receipt #), currency (3-letter code e.g. PHP or USD), subtotal, and totalAmount (numeric > 0).
2. Summarize a crisp double-entry journal description (e.g. "Office stationery purchase from National Book Store").
3. Extract individual line items if visible.
4. Predict balanced double-entry lines using valid account codes from the Chart of Accounts above so total debits equal total credits and equal totalAmount. Usually Debit an Expense or Asset and Credit Cash / Bank / Credit Card / Accounts Payable, OR for sales Debit Cash/AR and Credit Revenue. Do not invent tax lines.
5. Suggest a short lowercase keyword (suggestedRuleKeyword) from the vendor name so the owner can save this prediction as a reusable COA rule.`;

      const parts: Array<{ text: string } | { inlineData: { mimeType: string; data: string } }> = [];

      if (fileDataUrl) {
        const parsed = parseDataUrl(fileDataUrl);
        if (!parsed) {
          return res.status(400).json({ error: 'Invalid uploaded file encoding.' });
        }
        parts.push({
          inlineData: {
            mimeType: parsed.mimeType,
            data: parsed.data,
          },
        });
      }
      parts.push({ text: promptText });

      const response = await ai.models.generateContent({
        model: GEMINI_MODEL,
        contents: [{ role: 'user', parts }],
        config: {
          temperature: 0.15,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              vendorName: { type: Type.STRING },
              documentType: { type: Type.STRING },
              entryDate: { type: Type.STRING },
              referenceNumber: { type: Type.STRING },
              currency: { type: Type.STRING },
              paymentMethod: { type: Type.STRING },
              subtotal: { type: Type.NUMBER },
              totalAmount: { type: Type.NUMBER },
              description: { type: Type.STRING },
              suggestedRuleKeyword: { type: Type.STRING },
              confidence: { type: Type.NUMBER },
              reasoning: { type: Type.STRING },
              lineItems: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    name: { type: Type.STRING },
                    quantity: { type: Type.NUMBER },
                    amount: { type: Type.NUMBER },
                  },
                  required: ['name', 'amount'],
                },
              },
              predictedLines: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    accountCode: { type: Type.STRING },
                    accountName: { type: Type.STRING },
                    debit: { type: Type.NUMBER },
                    credit: { type: Type.NUMBER },
                    lineDescription: { type: Type.STRING },
                  },
                  required: ['accountCode', 'debit', 'credit'],
                },
              },
            },
            required: [
              'vendorName',
              'entryDate',
              'totalAmount',
              'description',
              'predictedLines',
              'reasoning',
              'confidence',
            ],
          },
        },
      });

      const rawOutput = response.text;
      if (!rawOutput) {
        return res.status(502).json({ error: 'AI returned an empty response.' });
      }

      let parsedJson: unknown;
      try {
        parsedJson = JSON.parse(rawOutput);
      } catch {
        return res.status(502).json({ error: 'AI returned an unreadable response. Please try again.' });
      }
      return res.json({ extraction: parsedJson });
    } catch (err: unknown) {
      // Log details server-side only; never echo provider errors (they can contain key/config hints).
      console.error('Gemini /api/ai/scan-document error:', err);
      return res.status(500).json({ error: 'Failed to analyze the document. Please try again.' });
    }
  });

  // --------------------------------------------------------------------------
  // Mobile PWA & Android APK Project Export APIs
  // --------------------------------------------------------------------------
  app.use('/api/mobile', (req, res, next) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, HEAD, OPTIONS');
    res.setHeader(
      'Access-Control-Expose-Headers',
      'Content-Disposition, Content-Length, Accept-Ranges, Content-Range'
    );
    if (req.method === 'OPTIONS') {
      return res.status(204).end();
    }
    next();
  });

  let cachedApkMeta: { mtimeMs: number; size: number; sha256: string } | null = null;
  const getApkFileMetadata = () => {
    const apkCandidates = [
      path.resolve(__dirname, 'downloads', 'e-accountant.apk'),
      path.resolve(__dirname, 'dist-apk', 'e-accountant-mobile-only.apk'),
    ];
    const apkPath = apkCandidates.find((p) => fs.existsSync(p)) ?? apkCandidates[0];
    if (!fs.existsSync(apkPath)) {
      return { apkPath, apkReady: false, apkSizeBytes: 0, apkSha256: '' };
    }
    const stat = fs.statSync(apkPath);
    if (!cachedApkMeta || cachedApkMeta.mtimeMs !== stat.mtimeMs || cachedApkMeta.size !== stat.size) {
      const hash = crypto.createHash('sha256').update(fs.readFileSync(apkPath)).digest('hex');
      cachedApkMeta = { mtimeMs: stat.mtimeMs, size: stat.size, sha256: hash };
    }
    return {
      apkPath,
      apkReady: true,
      apkSizeBytes: stat.size,
      apkSha256: cachedApkMeta.sha256,
    };
  };

  const sanitizePackageId = (raw?: string) => {
    const cleaned = (raw || 'com.eaccountant.app').trim().toLowerCase();
    return /^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*)+$/.test(cleaned)
      ? cleaned
      : 'com.eaccountant.app';
  };

  const sanitizeAppName = (raw?: string) => {
    const cleaned = (raw || 'e-Accountant').replace(/[<>&"']/g, '').trim();
    return cleaned.slice(0, 32) || 'e-Accountant';
  };

  const buildTwaManifest = (packageId: string, appName: string, webUrl: string) => {
    let host = 'localhost';
    try {
      host = new URL(webUrl).host;
    } catch {
      // use default host
    }
    return {
      packageId,
      host,
      name: appName,
      launcherName: appName.slice(0, 12),
      display: 'standalone',
      themeColor: '#F7931E',
      navigationColor: '#F4F6FA',
      navigationColorDark: '#121622',
      navigationDividerColor: '#E2E7F2',
      navigationDividerColorDark: '#181F30',
      backgroundColor: '#F4F6FA',
      enableNotifications: true,
      startUrl: '/',
      iconUrl: `${webUrl.replace(/\/$/, '')}/pwa-512x512.png`,
      maskableIconUrl: `${webUrl.replace(/\/$/, '')}/pwa-maskable-512x512.png`,
      splashScreenFadeOutDuration: 300,
      signingKey: {
        path: './android.keystore',
        alias: 'eaccountant',
      },
      appVersionName: '1.0.0',
      appVersionCode: 1,
      shortcuts: [
        { name: 'Bookshelf', shortName: 'Books', url: '/shelf', chosenIconUrl: `${webUrl.replace(/\/$/, '')}/pwa-192x192.png` },
        { name: 'Journal', shortName: 'Journal', url: '/journal', chosenIconUrl: `${webUrl.replace(/\/$/, '')}/pwa-192x192.png` },
        { name: 'Reports', shortName: 'Reports', url: '/reports', chosenIconUrl: `${webUrl.replace(/\/$/, '')}/pwa-192x192.png` },
      ],
      generatorApp: 'bubblewrap-cli',
      webManifestUrl: `${webUrl.replace(/\/$/, '')}/manifest.webmanifest`,
      fallbackType: 'customtabs',
      enableSiteSettingsShortcut: 'true',
      isChromeOSOnly: false,
      orientation: 'default',
    };
  };

  app.get('/api/mobile/status', (_req, res) => {
    const distPath = path.resolve(__dirname, 'dist');
    const mobileDistPath = path.resolve(__dirname, 'dist-mobile');
    const publicPath = path.resolve(__dirname, 'public');
    const wrapperPath = path.resolve(__dirname, 'android-template', 'wrapper', 'gradlew');
    const distReady = fs.existsSync(path.join(distPath, 'index.html'));
    const mobileDistReady = fs.existsSync(path.join(mobileDistPath, 'index.html'));
    const { apkReady, apkSizeBytes, apkSha256 } = getApkFileMetadata();
    const wrapperReady = fs.existsSync(wrapperPath);
    const iconsReady =
      fs.existsSync(path.join(publicPath, 'pwa-192x192.png')) &&
      fs.existsSync(path.join(publicPath, 'pwa-512x512.png')) &&
      fs.existsSync(path.join(publicPath, 'pwa-maskable-512x512.png'));

    res.json({
      appName: 'e-Accountant',
      packageId: 'com.eaccountant.app',
      versionName: '1.0.0',
      versionCode: 1,
      minSdk: 23,
      targetSdk: 36,
      distReady,
      mobileDistReady,
      apkReady,
      apkSizeBytes,
      apkSha256,
      apkDownloadUrl: apkReady ? '/api/mobile/export-apk' : '',
      wrapperReady,
      iconsReady,
      manifestReady: fs.existsSync(path.join(publicPath, 'manifest.webmanifest')),
      serviceWorkerReady: fs.existsSync(path.join(publicPath, 'sw.js')),
      sharedAppUrl: DEFAULT_SHARED_URL,
    });
  });

  const handleServeApk = (_req: express.Request, res: express.Response) => {
    try {
      const { apkPath, apkReady } = getApkFileMetadata();
      if (!apkReady) {
        return res.status(404).json({ error: 'Compiled APK binary is not available on this host yet.' });
      }
      return res.sendFile(apkPath, {
        headers: {
          'Content-Type': 'application/vnd.android.package-archive',
          'Content-Disposition':
            'attachment; filename="e-accountant.apk"; filename*=UTF-8\'\'e-accountant.apk',
          'X-Content-Type-Options': 'nosniff',
          'Cache-Control': 'no-store',
        },
      });
    } catch (err) {
      console.error('Failed to stream compiled APK:', err);
      return res.status(500).json({ error: 'Unable to download compiled APK.' });
    }
  };

  app.get('/api/mobile/export-apk', handleServeApk);
  app.get('/download/e-accountant.apk', handleServeApk);
  app.get('/download/e-accountant-mobile-only.apk', handleServeApk);

  app.get('/api/mobile/twa-manifest.json', (req, res) => {
    const packageId = sanitizePackageId(req.query.packageId as string | undefined);
    const appName = sanitizeAppName(req.query.appName as string | undefined);
    const webUrl = ((req.query.webUrl as string | undefined) || DEFAULT_SHARED_URL).trim();
    const manifest = buildTwaManifest(packageId, appName, webUrl);
    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Content-Disposition', 'attachment; filename="twa-manifest.json"');
    res.send(JSON.stringify(manifest, null, 2));
  });

  app.get('/api/mobile/export-mobile-only-www', async (req, res) => {
    try {
      const packageId = sanitizePackageId(req.query.packageId as string | undefined);
      const appName = sanitizeAppName(req.query.appName as string | undefined);

      const mobileDistPath = path.resolve(__dirname, 'dist-mobile');
      const distPath = path.resolve(__dirname, 'dist');
      const publicPath = path.resolve(__dirname, 'public');
      const sourceDir = fs.existsSync(path.join(mobileDistPath, 'index.html'))
        ? mobileDistPath
        : fs.existsSync(path.join(distPath, 'index.html'))
        ? distPath
        : publicPath;

      const zip = new JSZip();
      const wwwFolder = zip.folder('www');
      if (wwwFolder && fs.existsSync(sourceDir)) {
        await addDirectoryToZip(wwwFolder, sourceDir);
      }

      zip.file(
        'capacitor.config.json',
        JSON.stringify(
          {
            appId: packageId,
            appName,
            webDir: 'www',
            bundledWebRuntime: false,
            server: {
              androidScheme: 'https',
            },
            android: {
              backgroundColor: '#F4F6FA',
              allowMixedContent: false,
            },
          },
          null,
          2
        )
      );

      zip.file(
        'README.md',
        `# ${appName} — Standalone Mobile-Only Web Assets (www/)

This archive contains the compiled mobile-only build (no desktop sidebar, no landing page, no Mobile Preview simulator).
Drop \`www/\` and \`capacitor.config.json\` directly into Capacitor (\`npx cap sync android\`), Cordova, or any APK packager.
`
      );

      const zipBuffer = await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
      const safeFileSlug = appName.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'e-accountant';
      res.setHeader('Content-Type', 'application/zip');
      res.setHeader('Content-Disposition', `attachment; filename="${safeFileSlug}-mobile-only-www.zip"`);
      res.setHeader('Content-Length', String(zipBuffer.length));
      return res.send(zipBuffer);
    } catch (err) {
      console.error('Failed to generate mobile-only www bundle:', err);
      return res.status(500).json({ error: 'Unable to generate mobile-only www bundle.' });
    }
  });

  app.get('/api/mobile/export-android-apk-kit', async (req, res) => {
    try {
      const packageId = sanitizePackageId(req.query.packageId as string | undefined);
      const appName = sanitizeAppName(req.query.appName as string | undefined);

      const mobileDistPath = path.resolve(__dirname, 'dist-mobile');
      const distPath = path.resolve(__dirname, 'dist');
      const publicPath = path.resolve(__dirname, 'public');
      const wrapperPath = path.resolve(__dirname, 'android-template', 'wrapper');
      const mobileDistReady = fs.existsSync(path.join(mobileDistPath, 'index.html'));
      const sourceDir = mobileDistReady
        ? mobileDistPath
        : fs.existsSync(path.join(distPath, 'index.html'))
        ? distPath
        : publicPath;

      const zipBuffer = await buildAndroidProjectZip({
        packageId,
        appName,
        mobileDistDir: sourceDir,
        publicDir: publicPath,
        wrapperDir: wrapperPath,
        mobileDistReady,
      });

      const safeFileSlug = appName.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'e-accountant';
      res.setHeader('Content-Type', 'application/zip');
      res.setHeader('Content-Disposition', `attachment; filename="${safeFileSlug}-mobile-only-apk-kit.zip"`);
      res.setHeader('Content-Length', String(zipBuffer.length));
      return res.send(zipBuffer);
    } catch (err) {
      console.error('Failed to generate Android APK kit:', err);
      return res.status(500).json({ error: 'Unable to generate Android APK project bundle.' });
    }
  });

  app.get('/api/mobile/export-ui-ux-zip', async (_req, res) => {
    try {
      const uiZipPath = path.resolve(__dirname, 'dist-apk', 'e-accountant-ui-ux-design.zip');
      if (fs.existsSync(uiZipPath)) {
        const stat = fs.statSync(uiZipPath);
        res.setHeader('Content-Type', 'application/zip');
        res.setHeader('Content-Disposition', 'attachment; filename="e-accountant-ui-ux-design.zip"');
        res.setHeader('Content-Length', String(stat.size));
        return fs.createReadStream(uiZipPath).pipe(res);
      }

      const zip = new JSZip();
      const rootFolder = zip.folder('e-accountant-ui-ux-design');
      if (!rootFolder) {
        return res.status(500).json({ error: 'Unable to initialize UI/UX ZIP folder.' });
      }

      const configFiles = [
        'package.json',
        'index.html',
        'tailwind.config.js',
        'postcss.config.js',
        'tsconfig.json',
        'tsconfig.node.json',
        'vite.config.ts',
      ];
      for (const fileName of configFiles) {
        const abs = path.resolve(__dirname, fileName);
        if (fs.existsSync(abs)) {
          rootFolder.file(fileName, await fsp.readFile(abs));
        }
      }

      const srcDir = path.resolve(__dirname, 'src');
      const srcFolder = rootFolder.folder('src');
      if (srcFolder && fs.existsSync(srcDir)) {
        await addDirectoryToZip(srcFolder, srcDir);
      }

      const publicDir = path.resolve(__dirname, 'public');
      const publicFolder = rootFolder.folder('public');
      if (publicFolder && fs.existsSync(publicDir)) {
        await addDirectoryToZip(publicFolder, publicDir);
      }

      rootFolder.file(
        'README.md',
        `# e-Accountant — UI/UX Design Source Code

## Included UI/UX Modules
- \`src/index.css\` & \`tailwind.config.js\` — Tactile Neomorphic design system tokens (Light, Dark, Soft Slate presets, extruded/inset shadows, typography: Plus Jakarta Sans, Outfit, JetBrains Mono)
- \`src/components/layout/\` — Responsive Shell, Sidebar, Topbar, MobileNav, MobileBottomNav, ResponsiveLayoutEngine
- \`src/components/book/\` — Journal workspace, PhysicalJournalBookMode, DeepDiveJournalMode, ReceiptTrayPanel, LedgerBookTab, TrialBalanceTab, FinancialHealthTab
- \`src/components/mobile/\` — SwipeActionCard, MobileBottomSheet, MobilePinLockOverlay, OfflineIndicator
- \`src/components/theme/\` & \`src/context/ThemeContext.tsx\` — Live accent hue slider, swatches, and theme presets
- \`src/pages/\` — Login, Register, Bookshelf, BookWorkspace, Dashboard, Journal, Ledger, Reports, Recurring, Accounts, Settings
- \`public/\` — SVG app icon, PNG launcher icons, and PWA assets

## Run Locally
\`\`\`bash
npm install
npm run dev
\`\`\`
`
      );

      const zipBuffer = await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
      res.setHeader('Content-Type', 'application/zip');
      res.setHeader('Content-Disposition', 'attachment; filename="e-accountant-ui-ux-design.zip"');
      res.setHeader('Content-Length', String(zipBuffer.length));
      return res.send(zipBuffer);
    } catch (err) {
      console.error('Failed to package UI/UX ZIP:', err);
      return res.status(500).json({ error: 'Unable to package UI/UX design ZIP.' });
    }
  });

  // Mount Vite dev middleware in development or static dist in production
  const distPath = path.resolve(__dirname, 'dist');
  const hasBuiltDist = fs.existsSync(path.join(distPath, 'index.html'));
  const isDevLifecycle =
    process.env.npm_lifecycle_event === 'dev' ||
    process.env.NODE_ENV === 'development';
  const isProductionRuntime =
    hasBuiltDist &&
    !isDevLifecycle &&
    (process.env.NODE_ENV === 'production' ||
      process.env.npm_lifecycle_event === 'start' ||
      Boolean(process.env.K_SERVICE));

  if (isProductionRuntime) {
    app.use(
      express.static(distPath, {
        index: false,
        setHeaders: (res, filePath) => {
          if (filePath.endsWith('index.html') || filePath.endsWith('sw.js')) {
            res.setHeader('Cache-Control', 'no-cache');
          } else if (filePath.includes(`${path.sep}assets${path.sep}`)) {
            res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
          }
        },
      })
    );
    app.use((req, res) => {
      // A missing hashed asset must be a real 404, not index.html (which breaks dynamic imports)
      if (req.path.startsWith('/assets/') || /\.(js|css|map|png|svg|webmanifest)$/.test(req.path)) {
        return res.status(404).type('text/plain').send('Not found');
      }
      res.setHeader('Cache-Control', 'no-cache');
      res.sendFile(path.join(distPath, 'index.html'));
    });
  } else {
    if (process.env.NODE_ENV === 'production' || process.env.K_SERVICE) {
      // vite is a devDependency; never fall through to the dev server in production.
      throw new Error(
        'No production build found at dist/index.html. Run "npm run build" before "npm start".'
      );
    }
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`e-Accountant server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Fatal server startup error:', err);
  process.exit(1);
});
