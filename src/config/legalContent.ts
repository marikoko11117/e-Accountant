import privacyPolicy from './legal/1-privacy-policy.txt?raw';
import cookiesAndStorage from './legal/2-cookies-and-storage.txt?raw';
import termsOfService from './legal/3-terms-of-service.txt?raw';
import planTerms from './legal/4-plan-terms.txt?raw';
import operatorDetails from './legal/5-operator-details.txt?raw';
import servicesAndSdks from './legal/6-services-and-sdks.txt?raw';

export type LegalTabId =
  | 'privacy'
  | 'cookies'
  | 'terms'
  | 'refund'
  | 'business'
  | 'sdks';

export const LEGAL_TEXTS: Record<LegalTabId, string> = {
  privacy: privacyPolicy,
  cookies: cookiesAndStorage,
  terms: termsOfService,
  refund: planTerms,
  business: operatorDetails,
  sdks: servicesAndSdks,
};

export const LEGAL_TAB_TITLES: Record<LegalTabId, string> = {
  privacy: 'Privacy Policy',
  cookies: 'Cookies & Storage',
  terms: 'Terms of Service',
  refund: 'Plan Terms',
  business: 'Operator Details',
  sdks: 'Services & SDKs',
};
