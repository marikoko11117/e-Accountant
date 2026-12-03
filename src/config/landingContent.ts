import { Language } from '../types/user';

export type VisitorPlatform = 'android' | 'ios' | 'desktop';

export interface LandingEnvConfig {
  apkUrl: string;
  apkVersion: string;
  apkSize: string;
  apkSha256: string;
  playUrl: string;
  webAppUrl: string;
}

export type FeatureIconId =
  | 'sparkles'
  | 'camera'
  | 'scale'
  | 'book-open'
  | 'activity'
  | 'repeat'
  | 'lock'
  | 'download';

export interface LandingFeatureItem {
  id: string;
  icon: FeatureIconId;
  title: string;
  description: string;
}

export interface LandingFaqItem {
  id: string;
  question: string;
  answer: string;
}

export interface LandingBubbleItem {
  id: string;
  label: string;
  amount: string;
  direction: 'in' | 'out';
  accountHint: string;
}

export interface LandingContent {
  skipToContent: string;
  brandName: string;
  nav: {
    features: string;
    howItWorks: string;
    download: string;
    faq: string;
    openWebApp: string;
    openMenuLabel: string;
    closeMenuLabel: string;
    themeToggleToDark: string;
    themeToggleToLight: string;
    languageToggleLabel: string;
  };
  hero: {
    headline: string;
    subhead: string;
    primaryCta: string;
    secondaryCta: string;
    phoneTitle: string;
    phoneSubtitle: string;
    cashLabel: string;
    cashAmount: string;
    netLabel: string;
    netAmount: string;
    booksCheckLabel: string;
    liquidityLabel: string;
    liquidityValue: string;
    liquidityStatus: string;
    marginLabel: string;
    marginValue: string;
    marginStatus: string;
    bubblesAriaLabel: string;
    bubbles: LandingBubbleItem[];
  };
  trustStrip: {
    ariaLabel: string;
    items: Array<{
      id: string;
      icon: 'wifi-off' | 'hard-drive' | 'camera' | 'shield-check';
      title: string;
      detail: string;
    }>;
  };
  features: {
    heading: string;
    subheading: string;
    items: LandingFeatureItem[];
  };
  demo: {
    heading: string;
    subheading: string;
    tablistLabel: string;
    tabs: {
      home: string;
      add: string;
      activity: string;
      reports: string;
    };
    homeView: {
      periodLabel: string;
      cashTitle: string;
      cashValue: string;
      owedToYouTitle: string;
      owedToYouValue: string;
      youOweTitle: string;
      youOweValue: string;
      booksCheckOk: string;
      healthHeading: string;
      healthMetrics: Array<{ label: string; value: string; statusText: string }>;
    };
    addView: {
      modeMoneyIn: string;
      modeMoneyOut: string;
      amountLabel: string;
      presetAmounts: number[];
      fromLabel: string;
      toLabel: string;
      previewHeading: string;
      moneyInFrom: string;
      moneyInTo: string;
      moneyOutFrom: string;
      moneyOutTo: string;
      upLabel: string;
      downLabel: string;
      debitWord: string;
      creditWord: string;
      balanceRuleNote: string;
    };
    activityView: {
      heading: string;
      entries: Array<{
        id: string;
        date: string;
        title: string;
        category: string;
        amount: string;
        direction: 'in' | 'out';
        status: string;
      }>;
    };
    reportsView: {
      heading: string;
      trialBalanceTitle: string;
      trialBalanceStatus: string;
      debitsLabel: string;
      debitsValue: string;
      creditsLabel: string;
      creditsValue: string;
      incomeStatementTitle: string;
      revenueLabel: string;
      revenueValue: string;
      expensesLabel: string;
      expensesValue: string;
      netIncomeLabel: string;
      netIncomeValue: string;
      exportHint: string;
    };
  };
  howItWorks: {
    heading: string;
    subheading: string;
    steps: Array<{
      number: string;
      title: string;
      description: string;
      visualLabel: string;
      visualDetail: string;
    }>;
  };
  noJargon: {
    heading: string;
    subheading: string;
    pairs: Array<{
      plain: string;
      accountingTerm: string;
      explanation: string;
    }>;
  };
  download: {
    heading: string;
    subheading: string;
    recommendedBadge: string;
    comingSoonBadge: string;
    copiedText: string;
    androidCard: {
      title: string;
      subtitle: string;
      downloadBtn: string;
      comingSoonBtn: string;
      comingSoonNote: string;
      versionLabel: string;
      sizeLabel: string;
      minAndroidLabel: string;
      minAndroidValue: string;
      shaLabel: string;
      copyShaBtn: string;
      copyLinkBtn: string;
      shareBtn: string;
      installGuideToggle: string;
      installSteps: string[];
      warningTitle: string;
      warningNote: string;
      backupReminder: string;
    };
    pwaCard: {
      title: string;
      subtitle: string;
      installBtn: string;
      installedText: string;
      browserHint: string;
      iosHeading: string;
      iosNoApkNote: string;
      iosSteps: string[];
    };
    browserCard: {
      title: string;
      subtitle: string;
      openBtn: string;
      note: string;
    };
    playCard: {
      title: string;
      subtitle: string;
      openBtn: string;
      comingSoonNote: string;
    };
    stickyBar: {
      label: string;
      sublabel: string;
      cta: string;
    };
  };
  faq: {
    heading: string;
    subheading: string;
    items: LandingFaqItem[];
  };
}

function readEnv(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

function sanitizeHref(raw: string, fallback = ''): string {
  const trimmed = raw.trim();
  if (!trimmed) return fallback;
  if (trimmed.startsWith('/')) return trimmed;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
  } catch {
    return fallback;
  }
  return fallback;
}

export function getLandingDownloadLinks(
  override?: Partial<LandingEnvConfig>
): LandingEnvConfig {
  const envApkUrl = readEnv(import.meta.env && import.meta.env.VITE_APK_URL);
  const envApkVersion = readEnv(import.meta.env && import.meta.env.VITE_APK_VERSION);
  const envApkSize = readEnv(import.meta.env && import.meta.env.VITE_APK_SIZE);
  const envApkSha256 = readEnv(import.meta.env && import.meta.env.VITE_APK_SHA256);
  const envPlayUrl = readEnv(import.meta.env && import.meta.env.VITE_PLAY_URL);
  const envWebAppUrl = readEnv(import.meta.env && import.meta.env.VITE_WEB_APP_URL) || '/login';

  return {
    apkUrl: sanitizeHref(override?.apkUrl ?? envApkUrl, ''),
    apkVersion: (override?.apkVersion ?? envApkVersion).trim(),
    apkSize: (override?.apkSize ?? envApkSize).trim(),
    apkSha256: (override?.apkSha256 ?? envApkSha256).trim(),
    playUrl: sanitizeHref(override?.playUrl ?? envPlayUrl, ''),
    webAppUrl: sanitizeHref(override?.webAppUrl ?? envWebAppUrl, '/login') || '/login',
  };
}

export function detectVisitorPlatform(userAgent?: string): VisitorPlatform {
  const ua = (
    userAgent ?? (typeof navigator !== 'undefined' ? navigator.userAgent : '')
  ).toLowerCase();

  if (/iphone|ipad|ipod/.test(ua)) {
    return 'ios';
  }
  // iPadOS desktop-mode Safari identifies as Mac with touch support
  if (
    !userAgent &&
    typeof navigator !== 'undefined' &&
    /macintosh/.test(ua) &&
    typeof navigator.maxTouchPoints === 'number' &&
    navigator.maxTouchPoints > 1
  ) {
    return 'ios';
  }
  if (/android/.test(ua)) {
    return 'android';
  }
  return 'desktop';
}

export const LANDING_CONTENT: Record<Language, LandingContent> = {
  en: {
    skipToContent: 'Skip to main content',
    brandName: 'e-Accountant',
    nav: {
      features: 'Features',
      howItWorks: 'How it works',
      download: 'Download',
      faq: 'FAQ',
      openWebApp: 'Open web app',
      openMenuLabel: 'Open navigation menu',
      closeMenuLabel: 'Close navigation menu',
      themeToggleToDark: 'Switch to dark theme',
      themeToggleToLight: 'Switch to light theme',
      languageToggleLabel: 'Switch language',
    },
    hero: {
      headline: 'Bookkeeping you can understand at a glance.',
      subhead:
        'Record everyday money in and money out, attach receipts, check that your books balance, and review real business health offline on Android or in your browser.',
      primaryCta: 'Download for Android',
      secondaryCta: 'Open in browser',
      phoneTitle: 'Dashboard',
      phoneSubtitle: 'Books balanced',
      cashLabel: 'Cash on hand',
      cashAmount: '$4,820.00',
      netLabel: 'Net income (month)',
      netAmount: '+$1,390.00',
      booksCheckLabel: 'Books balanced',
      liquidityLabel: 'Liquidity',
      liquidityValue: '2.4x',
      liquidityStatus: 'Good',
      marginLabel: 'Profit margin',
      marginValue: '31%',
      marginStatus: 'Good',
      bubblesAriaLabel: 'Sample transaction categories',
      bubbles: [
        {
          id: 'sales',
          label: 'Sales',
          amount: '+$640',
          direction: 'in',
          accountHint: 'Cash up · Income up',
        },
        {
          id: 'rent',
          label: 'Rent',
          amount: '-$450',
          direction: 'out',
          accountHint: 'Rent up · Cash down',
        },
        {
          id: 'food',
          label: 'Supplies',
          amount: '-$68',
          direction: 'out',
          accountHint: 'Supplies up · Cash down',
        },
        {
          id: 'savings',
          label: 'Transfer',
          amount: '$300',
          direction: 'in',
          accountHint: 'Bank up · Cash down',
        },
      ],
    },
    trustStrip: {
      ariaLabel: 'Privacy and offline facts',
      items: [
        {
          id: 'offline',
          icon: 'wifi-off',
          title: 'Works offline',
          detail: 'Mobile APK and cached PWA work without a connection.',
        },
        {
          id: 'local',
          icon: 'hard-drive',
          title: 'Stays on your device',
          detail: 'Standalone Android app keeps books locally on your phone.',
        },
        {
          id: 'camera',
          icon: 'camera',
          title: 'Camera only when you scan',
          detail: 'Permission is requested strictly when you tap scan receipt.',
        },
        {
          id: 'notrack',
          icon: 'shield-check',
          title: 'No ads or trackers',
          detail: 'Zero advertising SDKs and zero third-party tracking cookies.',
        },
      ],
    },
    features: {
      heading: 'Built from real double-entry tools, written in plain words',
      subheading:
        'Every feature below runs inside the app right now—no bloated enterprise menus, no invented scores.',
      items: [
        {
          id: 'guided',
          icon: 'sparkles',
          title: 'Guided money in & out',
          description:
            'Pick everyday actions like Money in or Money out and watch the live preview before posting.',
        },
        {
          id: 'receipts',
          icon: 'camera',
          title: 'Receipt camera & tray',
          description:
            'Snap a receipt photo when you tap scan or attach a JPG, PNG, or PDF under 10 MB.',
        },
        {
          id: 'books-check',
          icon: 'scale',
          title: 'Books check & integrity repair',
          description:
            'Verifies debits equal credits in integer cents and recalculates account balances anytime.',
        },
        {
          id: 'reports',
          icon: 'book-open',
          title: 'General ledger & reports',
          description:
            'Drill into running ledger balances, Trial Balance, Income Statement, and Balance Sheet.',
        },
        {
          id: 'health',
          icon: 'activity',
          title: 'Honest money-health gauges',
          description:
            'Tracks liquidity, debt load, profit margin, and cash runway—never inventing numbers on empty books.',
        },
        {
          id: 'recurring',
          icon: 'repeat',
          title: 'Recurring entries',
          description:
            'Schedule repeating rent, bills, or accruals with optional auto-reversal dates.',
        },
        {
          id: 'pin',
          icon: 'lock',
          title: '4-digit device PIN lock',
          description:
            'Add an optional 4-digit passcode screen to protect books on a shared phone or tablet.',
        },
        {
          id: 'exports',
          icon: 'download',
          title: 'Exports, backups & book close',
          description:
            'Export CSV, PDF, PNG, JPEG, or full JSON backups, and seal closed periods with CPA review notes.',
        },
      ],
    },
    demo: {
      heading: 'Try how the app feels before downloading',
      subheading:
        'Switch between tabs or flip Money in / Money out in the Add tab to see how debit and credit work in plain English.',
      tablistLabel: 'Interactive app preview tabs',
      tabs: {
        home: 'Home',
        add: 'Add',
        activity: 'Activity',
        reports: 'Reports',
      },
      homeView: {
        periodLabel: 'This month',
        cashTitle: 'Cash on hand',
        cashValue: '$4,820.00',
        owedToYouTitle: 'Owed to you',
        owedToYouValue: '$650.00',
        youOweTitle: 'You owe',
        youOweValue: '$310.00',
        booksCheckOk: 'Books balanced ($6,140.00 DR = CR)',
        healthHeading: 'Money health',
        healthMetrics: [
          { label: 'Liquidity', value: '2.4x', statusText: 'Good' },
          { label: 'Profit margin', value: '31%', statusText: 'Good' },
          { label: 'Cash runway', value: '8.5 mo', statusText: 'Good' },
        ],
      },
      addView: {
        modeMoneyIn: 'Money in',
        modeMoneyOut: 'Money out',
        amountLabel: 'Amount',
        presetAmounts: [45, 180, 450],
        fromLabel: 'Account 1',
        toLabel: 'Account 2',
        previewHeading: 'What will change',
        moneyInFrom: 'Cash on hand',
        moneyInTo: 'Sales income',
        moneyOutFrom: 'Rent expense',
        moneyOutTo: 'Cash on hand',
        upLabel: 'Goes up',
        downLabel: 'Goes down',
        debitWord: 'Debit',
        creditWord: 'Credit',
        balanceRuleNote: 'Both sides match automatically so your books always stay in balance.',
      },
      activityView: {
        heading: 'Recent entries',
        entries: [
          {
            id: 'je1',
            date: 'Dec 02',
            title: 'Design invoice payment',
            category: 'Cash ← Sales',
            amount: '+$640.00',
            direction: 'in',
            status: 'Posted',
          },
          {
            id: 'je2',
            date: 'Dec 01',
            title: 'Studio rent',
            category: 'Rent ← Cash',
            amount: '-$450.00',
            direction: 'out',
            status: 'Posted',
          },
          {
            id: 'je3',
            date: 'Nov 29',
            title: 'Paper & ink supplies',
            category: 'Supplies ← Cash',
            amount: '-$68.50',
            direction: 'out',
            status: 'Posted',
          },
        ],
      },
      reportsView: {
        heading: 'Reports snapshot',
        trialBalanceTitle: 'Books check (Trial Balance)',
        trialBalanceStatus: 'Balanced',
        debitsLabel: 'Total debits',
        debitsValue: '$6,140.00',
        creditsLabel: 'Total credits',
        creditsValue: '$6,140.00',
        incomeStatementTitle: 'Income Statement (This month)',
        revenueLabel: 'Income',
        revenueValue: '$2,180.00',
        expensesLabel: 'Expenses',
        expensesValue: '$790.00',
        netIncomeLabel: 'Net income',
        netIncomeValue: '$1,390.00',
        exportHint: 'Exportable as CSV, PDF, PNG, JPEG, or JSON backup',
      },
    },
    howItWorks: {
      heading: 'How it works in three everyday steps',
      subheading: 'Start with a simple 13-account starter list and grow when you need to.',
      steps: [
        {
          number: '01',
          title: 'Record',
          description:
            'Choose Money in, Money out, or a full manual entry, and attach a receipt photo if you have one.',
          visualLabel: 'Money out · $68.50',
          visualDetail: 'Supplies up · Cash down',
        },
        {
          number: '02',
          title: 'Check',
          description:
            'See your Books check stay balanced on every entry, and view running totals in your ledger.',
          visualLabel: 'Books balanced',
          visualDetail: 'Debits = Credits (0.00 diff)',
        },
        {
          number: '03',
          title: 'Understand',
          description:
            'Read cash on hand, profit margin, and monthly reports in plain language without guesswork.',
          visualLabel: 'Profit margin · 31%',
          visualDetail: 'Good · Above 15% target',
        },
      ],
    },
    noJargon: {
      heading: 'Plain words first, proper accounting underneath',
      subheading:
        'You get real double-entry math without having to memorize textbook phrases.',
      pairs: [
        {
          plain: 'Money in',
          accountingTerm: 'Income / Revenue',
          explanation: 'Payments you earn from sales or services.',
        },
        {
          plain: 'Money out',
          accountingTerm: 'Expense',
          explanation: 'Everyday costs like rent, supplies, and utilities.',
        },
        {
          plain: 'Books check',
          accountingTerm: 'Trial Balance',
          explanation: 'Confirms total debits equal total credits down to the cent.',
        },
        {
          plain: 'Cancel entry',
          accountingTerm: 'Void with reason',
          explanation: 'Reverses balances cleanly while keeping an immutable history.',
        },
      ],
    },
    download: {
      heading: 'Get e-Accountant on your device',
      subheading:
        'Use the standalone Android APK offline, install the browser app on any phone or desktop, or sign in on the web.',
      recommendedBadge: 'Best fit for your device',
      comingSoonBadge: 'Coming soon',
      copiedText: 'Copied',
      androidCard: {
        title: 'Android APK (Offline)',
        subtitle: 'Runs 100% locally on Android 6.0+ with optional 4-digit PIN lock.',
        downloadBtn: 'Download APK',
        comingSoonBtn: 'Coming soon',
        comingSoonNote:
          'A prebuilt APK download URL is not configured yet for this site. Use "Install as an app" or "Open in browser" in the meantime.',
        versionLabel: 'Version',
        sizeLabel: 'File size',
        minAndroidLabel: 'Minimum Android',
        minAndroidValue: 'Android 6.0+ (API 23)',
        shaLabel: 'SHA-256 checksum',
        copyShaBtn: 'Copy SHA-256',
        copyLinkBtn: 'Copy link',
        shareBtn: 'Share',
        installGuideToggle: 'How to install the APK (4 steps)',
        installSteps: [
          'Tap Download APK above to save the .apk file to your Android phone.',
          'Open the downloaded file from your browser notification or Downloads app.',
          'When Android asks, enable "Allow from this source" (Install unknown apps) for your browser.',
          'Tap Install, then open e-Accountant. You can turn unknown-app permission back off afterward.',
        ],
        warningTitle: 'Why Android shows a security prompt',
        warningNote:
          'Android always warns when you install an APK outside Google Play. You can verify the file matches the SHA-256 checksum above before installing.',
        backupReminder:
          'Important: In the standalone Android app, books are saved locally on your phone. Always export a JSON backup in Settings before uninstalling or switching phones.',
      },
      pwaCard: {
        title: 'Install as an app (PWA)',
        subtitle: 'Add to your home screen on desktop Chrome/Edge, Android Chrome, or iPhone/iPad.',
        installBtn: 'Install app',
        installedText: 'Already installed on this device',
        browserHint:
          'Use your browser menu ("Install app" or "Add to Home Screen") to run e-Accountant in its own window with offline shell caching.',
        iosHeading: 'Using iPhone or iPad?',
        iosNoApkNote: 'iOS has no APK file—Android .apk files do not run on iPhone or iPad. Install via Safari instead:',
        iosSteps: [
          'Open this page in Safari on your iPhone or iPad.',
          'Tap the Share icon at the bottom (or top) of Safari.',
          'Scroll down and tap "Add to Home Screen", then tap Add.',
        ],
      },
      browserCard: {
        title: 'Open in browser',
        subtitle: 'Use the web app immediately on laptop, tablet, or phone.',
        openBtn: 'Open web app',
        note: 'Supports browser storage in Demo mode when enabled, or email sign-in when cloud storage is configured.',
      },
      playCard: {
        title: 'Google Play',
        subtitle: 'Automatic updates via the Play Store.',
        openBtn: 'Get it on Google Play',
        comingSoonNote: 'Play Store listing is not live yet—coming soon.',
      },
      stickyBar: {
        label: 'e-Accountant',
        sublabel: 'Android APK & Web App',
        cta: 'Download',
      },
    },
    faq: {
      heading: 'Frequently asked questions',
      subheading: 'Straightforward answers based strictly on how the app works today.',
      items: [
        {
          id: 'accounting-knowledge',
          question: 'Do I need accounting knowledge to start?',
          answer:
            'No. Guided Mode lets you pick everyday actions like "Money in" or "Money out" and previews which account goes up or down before you save. You can switch to manual debit and credit lines anytime.',
        },
        {
          id: 'where-data-stored',
          question: 'Where is my data stored?',
          answer:
            'In the standalone Android APK, all books, accounts, entries, receipts, and PINs stay locally on your device. In the web app, signed-in accounts use owner-scoped Firebase storage, while Demo mode stays only in your browser.',
        },
        {
          id: 'work-offline',
          question: 'Does it work offline?',
          answer:
            'Yes. The standalone Android build is engineered to run completely offline with local storage. On the web, the installed PWA caches the app shell so pages remain available offline.',
        },
        {
          id: 'iphone-ipad',
          question: 'Can I use it on iPhone or iPad?',
          answer:
            'Yes, through Safari using "Add to Home Screen" or directly in your mobile browser. iOS devices cannot install Android APK files, so there is no APK for iPhone or iPad.',
        },
        {
          id: 'backup',
          question: 'How do I back up my books?',
          answer:
            'Open Settings and click "Download Full Backup (.json)" to save your accounts, entries, receipts, and preferences, or export CSV, PDF, PNG, and JPEG copies from Reports and Journal.',
        },
        {
          id: 'update',
          question: 'How do I update the app?',
          answer:
            'For the web app or PWA, updates arrive automatically when you reload. If you installed an APK manually, download the newer APK version and install it over the existing app—export a JSON backup first to stay safe.',
        },
        {
          id: 'android-warning',
          question: 'Why does Android warn me when installing an APK?',
          answer:
            'Android displays a standard warning whenever an app is installed from a browser instead of Google Play. Verify the SHA-256 fingerprint shown above if provided, and turn browser install permission back off after installing.',
        },
        {
          id: 'delete-data',
          question: 'How do I delete my data?',
          answer:
            'Go to Settings → Data Rights & Account Deletion, optionally download a JSON backup first, and type the confirmation phrase to erase all local device data or delete your cloud account and records permanently.',
        },
      ],
    },
  },
  zh: {
    skipToContent: '跳至主要内容',
    brandName: 'e-Accountant',
    nav: {
      features: '功能',
      howItWorks: '使用流程',
      download: '下载',
      faq: '常见问题',
      openWebApp: '打开网页版',
      openMenuLabel: '打开导航菜单',
      closeMenuLabel: '关闭导航菜单',
      themeToggleToDark: '切换为深色主题',
      themeToggleToLight: '切换为浅色主题',
      languageToggleLabel: '切换语言',
    },
    hero: {
      headline: '一目了然的日常复式记账。',
      subhead:
        '用大白话记录每一笔收入和支出，拍照保存票据，随时核对账目平衡与财务健康度，支持 Android 离线安装与浏览器使用。',
      primaryCta: '下载 Android 版',
      secondaryCta: '在浏览器中打开',
      phoneTitle: '总览仪表盘',
      phoneSubtitle: '账目已平衡',
      cashLabel: '手头现金',
      cashAmount: '$4,820.00',
      netLabel: '本月净收益',
      netAmount: '+$1,390.00',
      booksCheckLabel: '账目已平衡',
      liquidityLabel: '流动比率',
      liquidityValue: '2.4x',
      liquidityStatus: '良好',
      marginLabel: '利润率',
      marginValue: '31%',
      marginStatus: '良好',
      bubblesAriaLabel: '示例记账分类',
      bubbles: [
        {
          id: 'sales',
          label: '销售收入',
          amount: '+$640',
          direction: 'in',
          accountHint: '现金增加 · 收入增加',
        },
        {
          id: 'rent',
          label: '房租',
          amount: '-$450',
          direction: 'out',
          accountHint: '房租增加 · 现金减少',
        },
        {
          id: 'food',
          label: '采购物料',
          amount: '-$68',
          direction: 'out',
          accountHint: '支出增加 · 现金减少',
        },
        {
          id: 'savings',
          label: '内部转账',
          amount: '$300',
          direction: 'in',
          accountHint: '银行增加 · 现金减少',
        },
      ],
    },
    trustStrip: {
      ariaLabel: '隐私与离线说明',
      items: [
        {
          id: 'offline',
          icon: 'wifi-off',
          title: '支持离线使用',
          detail: '独立 Android 应用与已安装的 PWA 均可离线打开。',
        },
        {
          id: 'local',
          icon: 'hard-drive',
          title: '数据保存在本机',
          detail: 'Android 独立版将所有账本和票据保存在手机本地。',
        },
        {
          id: 'camera',
          icon: 'camera',
          title: '仅在扫票据时请求相机',
          detail: '只有当您点击拍照扫描票据时才会请求相机权限。',
        },
        {
          id: 'notrack',
          icon: 'shield-check',
          title: '无广告与跟踪器',
          detail: '不内置广告 SDK，也不使用第三方跨站跟踪 Cookie。',
        },
      ],
    },
    features: {
      heading: '用日常语言包装真正的复式记账工具',
      subheading: '以下功能均已在应用中真实实现，没有虚构指标，也没有臃肿的菜单。',
      items: [
        {
          id: 'guided',
          icon: 'sparkles',
          title: '引导式收支与实时预览',
          description: '选择「收款」或「付款」模板，保存前直接预览哪两个账户增加或减少。',
        },
        {
          id: 'receipts',
          icon: 'camera',
          title: '票据拍照与附件托盘',
          description: '点击扫描时调用相机拍照，或上传 10 MB 以内的 JPG、PNG、PDF 票据。',
        },
        {
          id: 'books-check',
          icon: 'scale',
          title: '账目核对与余额重算',
          description: '按整数分验证借贷相等，并可在设置中随时重算所有账户余额。',
        },
        {
          id: 'reports',
          icon: 'book-open',
          title: '分类账与三大报表',
          description: '随时查看总分类账流水、试算平衡表、损益表和资产负债表。',
        },
        {
          id: 'health',
          icon: 'activity',
          title: '诚实的财务健康度指标',
          description: '计算流动比率、负债率、利润率与现金跑道；空账本直接提示数据不足。',
        },
        {
          id: 'recurring',
          icon: 'repeat',
          title: '周期性分录计划',
          description: '设定房租、水电或应计项目的定期分录，并支持自动转回日期。',
        },
        {
          id: 'pin',
          icon: 'lock',
          title: '4 位设备 PIN 锁',
          description: '可选择开启 4 位数字密码锁，保护共用手机或平板上的账本隐私。',
        },
        {
          id: 'exports',
          icon: 'download',
          title: '多格式导出、备份与结账签封',
          description: '支持 CSV、PDF、PNG、JPEG、完整 JSON 备份导出以及会计师审阅与结账签封。',
        },
      ],
    },
    demo: {
      heading: '下载前先在手机演示中体验一下',
      subheading: '点击下方标签页，并在「记一笔」中切换收款与付款，用直白文字理解借与贷。',
      tablistLabel: '交互式应用预览标签页',
      tabs: {
        home: '首页',
        add: '记一笔',
        activity: '流水',
        reports: '报表',
      },
      homeView: {
        periodLabel: '本月',
        cashTitle: '手头现金',
        cashValue: '$4,820.00',
        owedToYouTitle: '别人欠你',
        owedToYouValue: '$650.00',
        youOweTitle: '你欠别人',
        youOweValue: '$310.00',
        booksCheckOk: '账目已平衡（借贷均为 $6,140.00）',
        healthHeading: '财务健康',
        healthMetrics: [
          { label: '流动比率', value: '2.4x', statusText: '良好' },
          { label: '利润率', value: '31%', statusText: '良好' },
          { label: '现金跑道', value: '8.5 个月', statusText: '良好' },
        ],
      },
      addView: {
        modeMoneyIn: '收款',
        modeMoneyOut: '付款',
        amountLabel: '金额',
        presetAmounts: [45, 180, 450],
        fromLabel: '账户 1',
        toLabel: '账户 2',
        previewHeading: '将会发生什么变化',
        moneyInFrom: '手头现金',
        moneyInTo: '销售收入',
        moneyOutFrom: '房租支出',
        moneyOutTo: '手头现金',
        upLabel: '增加',
        downLabel: '减少',
        debitWord: '借方',
        creditWord: '贷方',
        balanceRuleNote: '两边金额自动相等，确保账目始终保持平衡。',
      },
      activityView: {
        heading: '最近分录',
        entries: [
          {
            id: 'je1',
            date: '12月02日',
            title: '收到设计款项',
            category: '现金 ← 销售收入',
            amount: '+$640.00',
            direction: 'in',
            status: '已过账',
          },
          {
            id: 'je2',
            date: '12月01日',
            title: '工作室房租',
            category: '房租 ← 现金',
            amount: '-$450.00',
            direction: 'out',
            status: '已过账',
          },
          {
            id: 'je3',
            date: '11月29日',
            title: '打印纸张与耗材',
            category: '办公耗材 ← 现金',
            amount: '-$68.50',
            direction: 'out',
            status: '已过账',
          },
        ],
      },
      reportsView: {
        heading: '报表概览',
        trialBalanceTitle: '账目核对（试算平衡表）',
        trialBalanceStatus: '已平衡',
        debitsLabel: '借方合计',
        debitsValue: '$6,140.00',
        creditsLabel: '贷方合计',
        creditsValue: '$6,140.00',
        incomeStatementTitle: '损益表（本月）',
        revenueLabel: '营业收入',
        revenueValue: '$2,180.00',
        expensesLabel: '费用支出',
        expensesValue: '$790.00',
        netIncomeLabel: '净收益',
        netIncomeValue: '$1,390.00',
        exportHint: '支持导出 CSV、PDF、PNG、JPEG 或完整 JSON 备份',
      },
    },
    howItWorks: {
      heading: '三步完成日常记账与核对',
      subheading: '用简明的 13 个新手账户开始，随着业务需要再逐步扩展。',
      steps: [
        {
          number: '01',
          title: '记录',
          description: '选择「收款」「付款」或手动输入多行分录，需要时随手拍下票据关联。',
          visualLabel: '付款 · $68.50',
          visualDetail: '办公耗材增加 · 现金减少',
        },
        {
          number: '02',
          title: '核对',
          description: '每笔分录自动检查借贷平衡，在分类账中随时追踪各账户累计余额。',
          visualLabel: '账目已平衡',
          visualDetail: '借方 = 贷方（差额 0.00）',
        },
        {
          number: '03',
          title: '看懂',
          description: '用直白文字查看手头现金、利润率与月度报表，不再靠猜。',
          visualLabel: '利润率 · 31%',
          visualDetail: '良好 · 高于 15% 目标',
        },
      ],
    },
    noJargon: {
      heading: '先说人话，底层仍是严谨复式记账',
      subheading: '不必死记硬背会计教材术语，也能拥有严谨可核查的账本。',
      pairs: [
        {
          plain: '收款',
          accountingTerm: '收入 / 营业额',
          explanation: '销售商品或提供服务收到的款项。',
        },
        {
          plain: '付款',
          accountingTerm: '费用 / 支出',
          explanation: '房租、耗材、水电等日常经营开销。',
        },
        {
          plain: '账目核对',
          accountingTerm: '试算平衡',
          explanation: '精确到分核实全部借方等于全部贷方。',
        },
        {
          plain: '作废分录',
          accountingTerm: '留痕冲销',
          explanation: '原分录不可改数额，填写原因冲销并保留完整审计记录。',
        },
      ],
    },
    download: {
      heading: '获取适合你设备的版本',
      subheading: '可下载离线 Android APK，在手机或电脑上安装网页应用（PWA），或直接在浏览器打开。',
      recommendedBadge: '推荐用于当前设备',
      comingSoonBadge: '即将推出',
      copiedText: '已复制',
      androidCard: {
        title: 'Android APK（离线版）',
        subtitle: '数据 100% 存储在 Android 6.0+ 本机，支持可选 4 位 PIN 锁。',
        downloadBtn: '下载 APK',
        comingSoonBtn: '即将推出',
        comingSoonNote: '当前站点尚未配置 APK 下载地址，请先使用右侧「安装为应用」或「浏览器打开」。',
        versionLabel: '版本',
        sizeLabel: '文件大小',
        minAndroidLabel: '最低系统要求',
        minAndroidValue: 'Android 6.0+ (API 23)',
        shaLabel: 'SHA-256 校验值',
        copyShaBtn: '复制 SHA-256',
        copyLinkBtn: '复制链接',
        shareBtn: '分享链接',
        installGuideToggle: '如何安装 APK（4 步说明）',
        installSteps: [
          '点击上方「下载 APK」，将 .apk 安装包保存到手机。',
          '在浏览器下载完成通知或系统「下载」应用中点击打开该文件。',
          '按系统提示为浏览器开启「安装未知应用 / 允许来自此来源的应用」。',
          '点击「安装」完成安装，随后可随时关闭未知应用安装权限。',
        ],
        warningTitle: '为什么 Android 会弹出安全提示',
        warningNote:
          '从 Google Play 以外渠道安装 APK 时，Android 系统都会弹出常规提示。若提供 SHA-256 校验值，可在安装前核对文件完整性。',
        backupReminder:
          '重要提示：Android 独立版的数据保存在手机本地。卸载或更换手机前，请务必在「设置」中下载 JSON 备份。',
      },
      pwaCard: {
        title: '安装为应用（PWA）',
        subtitle: '添加到桌面或主屏幕，支持桌面 Chrome/Edge、Android 与 iPhone/iPad。',
        installBtn: '安装应用',
        installedText: '当前设备已安装此应用',
        browserHint: '在支持安装提示的浏览器中点击安装，或通过浏览器菜单添加到主屏幕以获得独立窗口与离线外壳缓存。',
        iosHeading: '使用 iPhone 或 iPad？',
        iosNoApkNote: 'iOS 没有 APK 安装包——Android 的 .apk 文件无法在 iPhone/iPad 上运行，请使用 Safari 添加：',
        iosSteps: [
          '用 iPhone 或 iPad 上的 Safari 浏览器打开本页面。',
          '点击 Safari 底部（或顶部）的「分享」按钮。',
          '向下滑动选择「添加到主屏幕」，然后点击「添加」。',
        ],
      },
      browserCard: {
        title: '在浏览器中打开',
        subtitle: '无需下载安装包，在电脑、平板或手机浏览器中直接使用。',
        openBtn: '打开网页版',
        note: '支持启用后的本地演示模式，或使用邮箱登录（配置云端存储时）。',
      },
      playCard: {
        title: 'Google Play 商店',
        subtitle: '通过商店获取自动更新。',
        openBtn: '前往 Google Play 下载',
        comingSoonNote: 'Google Play 上架准备中——即将推出。',
      },
      stickyBar: {
        label: 'e-Accountant',
        sublabel: 'Android APK 与网页版',
        cta: '下载',
      },
    },
    faq: {
      heading: '常见问题解答',
      subheading: '基于应用当前真实行为的直白说明。',
      items: [
        {
          id: 'accounting-knowledge',
          question: '没有会计基础也能用吗？',
          answer:
            '可以。引导模式直接提供「收款」「付款」等日常操作，并在保存前用大白话预览哪个账户会增加或减少；熟悉后也可随时切换手动多行分录。',
        },
        {
          id: 'where-data-stored',
          question: '我的账目数据保存在哪里？',
          answer:
            '在 Android 独立版中，所有账本、科目、分录、票据和 PIN 密码都保存在手机本地。在网页版中，登录账号使用个人隔离的 Firebase 存储，演示模式则仅留在当前浏览器。',
        },
        {
          id: 'work-offline',
          question: '没有网络时能用吗？',
          answer:
            '可以。Android 独立版专为完全离线使用而构建；在浏览器安装 PWA 后，服务工作线程也会缓存应用外壳以支持离线打开。',
        },
        {
          id: 'iphone-ipad',
          question: '能在 iPhone 或 iPad 上使用吗？',
          answer:
            '可以，请用 Safari 浏览器打开本页并选择「添加到主屏幕」，或直接在手机浏览器中使用。由于系统限制，iPhone 和 iPad 不存在 APK 安装包。',
        },
        {
          id: 'backup',
          question: '如何备份我的账本？',
          answer:
            '进入「设置」点击「下载完整备份 (.json)」，即可把账户、分录、票据与偏好设置保存到本地；也可在报表和日记账中导出 CSV、PDF、PNG 或 JPEG 文件。',
        },
        {
          id: 'update',
          question: '以后如何更新版本？',
          answer:
            '网页版和 PWA 在联网刷新后会自动更新。若是手动安装的 Android APK，请下载新版 APK 覆盖安装即可——覆盖或卸载前建议先导出一份 JSON 备份。',
        },
        {
          id: 'android-warning',
          question: '为什么安装 APK 时 Android 会发出警告？',
          answer:
            '任何从 Google Play 商店之外下载的 APK，Android 都会提醒来自未知来源。若页面提供 SHA-256 指纹，请先核对无误后再安装，安装后可关闭浏览器的未知来源权限。',
        },
        {
          id: 'delete-data',
          question: '如何彻底删除我的数据？',
          answer:
            '前往「设置 → 数据权利与账户删除」，如有需要可先下载 JSON 备份，然后输入确认短语即可清除本地所有账本数据或永久删除云端账户与记录。',
        },
      ],
    },
  },
};
