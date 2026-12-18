import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Meta, Title } from '@angular/platform-browser';
import { Router } from '@angular/router';
import { RouterTestingModule } from '@angular/router/testing';
import { DEFAULT_SEO, RouteSeoData, SeoService } from './seo.service';

@Component({ template: '' })
class DummyComponent {}

describe('SeoService', () => {
  let service: SeoService;
  let router: Router;
  let title: Title;
  let meta: Meta;

  const homeSeo: RouteSeoData = {
    title: 'Zip Captions — Home',
    description: 'Home description',
    robots: 'index, follow',
    canonicalPath: '/',
  };

  const aboutSeo: RouteSeoData = {
    title: 'About Zip Captions',
    description: 'About description',
    robots: 'index, follow',
    canonicalPath: '/about',
  };

  const privateSeo: RouteSeoData = {
    title: 'Settings — Zip Captions',
    description: 'Private settings description',
    robots: 'noindex, nofollow',
  };

  beforeEach(async () => {
    document.head.querySelectorAll('link[rel="canonical"]').forEach((el) => el.remove());

    await TestBed.configureTestingModule({
      declarations: [DummyComponent],
      imports: [
        RouterTestingModule.withRoutes([
          { path: '', component: DummyComponent, data: { seo: homeSeo } },
          { path: 'about', component: DummyComponent, data: { seo: aboutSeo } },
          { path: 'settings', component: DummyComponent, data: { seo: privateSeo } },
          { path: 'plain', component: DummyComponent },
        ]),
      ],
    }).compileComponents();

    service = TestBed.inject(SeoService);
    router = TestBed.inject(Router);
    title = TestBed.inject(Title);
    meta = TestBed.inject(Meta);
  });

  it('applies route SEO metadata, OG/Twitter tags, and canonical URL on navigation', async () => {
    service.init();

    await router.navigateByUrl('/about');
    expect(title.getTitle()).toBe(aboutSeo.title);
    expect(meta.getTag('name="description"')?.content).toBe(aboutSeo.description);
    expect(meta.getTag('name="robots"')?.content).toBe('index, follow');
    expect(meta.getTag('property="og:title"')?.content).toBe(aboutSeo.title);
    expect(meta.getTag('property="og:description"')?.content).toBe(aboutSeo.description);
    expect(meta.getTag('property="og:url"')?.content).toBe('https://zipcaptions.app/about');
    expect(meta.getTag('name="twitter:title"')?.content).toBe(aboutSeo.title);
    expect(meta.getTag('name="twitter:description"')?.content).toBe(aboutSeo.description);
    expect(document.head.querySelector('link[rel="canonical"]')?.getAttribute('href')).toBe('https://zipcaptions.app/about');
  });

  it('applies noindex, nofollow on private routes and strips query strings from canonical URL', async () => {
    service.init();

    await router.navigateByUrl('/settings?tab=translation');
    expect(title.getTitle()).toBe(privateSeo.title);
    expect(meta.getTag('name="robots"')?.content).toBe('noindex, nofollow');
    expect(document.head.querySelector('link[rel="canonical"]')?.getAttribute('href')).toBe('https://zipcaptions.app/settings');
  });

  it('falls back to default SEO metadata when a route has no seo data', async () => {
    service.init();

    await router.navigateByUrl('/plain');
    expect(title.getTitle()).toBe(DEFAULT_SEO.title);
    expect(meta.getTag('name="description"')?.content).toBe(DEFAULT_SEO.description);
    expect(meta.getTag('name="robots"')?.content).toBe('index, follow');
    expect(document.head.querySelector('link[rel="canonical"]')?.getAttribute('href')).toBe('https://zipcaptions.app/plain');
  });

  it('does not attach duplicate listeners when init is called multiple times', async () => {
    service.init();
    service.init();

    await router.navigateByUrl('/');
    expect(title.getTitle()).toBe(homeSeo.title);
    expect(document.head.querySelectorAll('link[rel="canonical"]').length).toBe(1);
  });
});
