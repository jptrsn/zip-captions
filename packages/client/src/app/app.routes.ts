import { Route } from '@angular/router';
import { AboutComponent } from './components/about/about.component';
import { HomeComponent } from './components/home/home.component';
import { PrivacyComponent } from './components/privacy/privacy.component';
import { TermsAndConditionsComponent } from './components/terms-and-conditions/terms-and-conditions.component';
import { CookiePolicyComponent } from './modules/settings/components/cookie-policy/cookie-policy.component';
import { NotFoundComponent } from './components/not-found/not-found.component';
import { externalUrlProvider } from './providers/external-url.provider';

export const appRoutes: Route[] = [
  {
    path: '',
    component: HomeComponent,
    data: {
      name: 'home',
      seo: {
        title: 'Zip Captions — Free, Privacy-First Live Captions & Transcripts in Your Browser',
        description:
          'Free, ad-free, privacy-first live captioning in your browser. Encrypted local transcripts (TXT/SRT/VTT), on-device live translation, P2P broadcasting, OBS Studio & Picture-in-Picture.',
        robots: 'index, follow',
        canonicalPath: '/',
      },
    },
  },
  {
    path: 'about',
    component: AboutComponent,
    data: {
      name: 'about',
      seo: {
        title: 'About Zip Captions — Free, Open-Source Browser Live Captioning',
        description:
          'Learn how Zip Captions provides free, ad-free, privacy-first live captions, encrypted local transcripts, on-device translation, and accessibility without paywalls.',
        robots: 'index, follow',
        canonicalPath: '/about',
      },
    },
  },
  { path: 'privacy', component: PrivacyComponent, resolve: { url: externalUrlProvider }, data: { url: 'https://www.zipsolutions.org/privacy.html' }},
  {
    path: 'terms',
    component: TermsAndConditionsComponent,
    data: {
      name: 'terms',
      seo: {
        title: 'Terms & Conditions — Zip Captions',
        description: 'Terms and conditions for using Zip Captions free browser-based live captioning and accessibility tools.',
        robots: 'index, follow',
        canonicalPath: '/terms',
      },
    },
  },
  { path: 'cookies', component: CookiePolicyComponent, resolve: { url: externalUrlProvider }, data: { url: 'https://www.zipsolutions.org/cookies.html' }},
  { path: 'settings', loadChildren: () => import('./modules/settings/settings.module').then(m => m.SettingsModule), data: { name: `settings`} },
  { path: 'stream', loadChildren: () => import('./modules/peer/peer.module').then(m =>m.PeerModule), data: { name: 'stream' }},
  { path: 'auth', loadChildren: () => import('./modules/auth/auth.module').then(m => m.AuthModule), data: { name: 'login' }},
  { path: 'user', loadChildren: () => import('./modules/user/user.module').then(m => m.UserModule), data: { name: 'account'}},
  {
    path: '**',
    component: NotFoundComponent,
    data: {
      seo: {
        title: 'Page Not Found — Zip Captions',
        description: 'The requested Zip Captions page could not be found.',
        robots: 'noindex, nofollow',
      },
    },
  }
];
