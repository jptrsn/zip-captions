import { DOCUMENT } from '@angular/common';
import { Inject, Injectable, OnDestroy } from '@angular/core';
import { Meta, Title } from '@angular/platform-browser';
import { ActivatedRoute, ActivatedRouteSnapshot, NavigationEnd, Router } from '@angular/router';
import { Subject, filter, takeUntil } from 'rxjs';

export interface RouteSeoData {
  title: string;
  description: string;
  robots?: string;
  canonicalPath?: string;
}

export const SITE_ORIGIN = 'https://zipcaptions.app';

export const DEFAULT_SEO: RouteSeoData = {
  title: 'Zip Captions — Free, Privacy-First Live Captions & Transcripts in Your Browser',
  description:
    'Free, ad-free, privacy-first live captioning in your browser. Encrypted local transcripts (TXT/SRT/VTT), on-device live translation, P2P broadcasting, OBS Studio & Picture-in-Picture.',
  robots: 'index, follow',
  canonicalPath: '/',
};

/**
 * Keeps document title, meta description, robots, Open Graph, Twitter Card, and canonical link
 * synchronized with the active Angular route.
 */
@Injectable({
  providedIn: 'root',
})
export class SeoService implements OnDestroy {
  private readonly destroy$ = new Subject<void>();
  private initialized = false;

  constructor(
    private readonly router: Router,
    private readonly activatedRoute: ActivatedRoute,
    private readonly titleService: Title,
    private readonly metaService: Meta,
    @Inject(DOCUMENT) private readonly document: Document
  ) {}

  init(): void {
    if (this.initialized) {
      return;
    }
    this.initialized = true;

    this.applyCurrentRouteSeo();

    this.router.events
      .pipe(
        filter((event): event is NavigationEnd => event instanceof NavigationEnd),
        takeUntil(this.destroy$)
      )
      .subscribe((event) => {
        this.applyCurrentRouteSeo(event.urlAfterRedirects);
      });
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  private applyCurrentRouteSeo(urlAfterRedirects?: string): void {
    const routeSeo = this.findNearestSeoData(this.activatedRoute.snapshot);
    const seo = routeSeo ?? DEFAULT_SEO;
    const path = this.normalizePath(routeSeo?.canonicalPath ?? urlAfterRedirects ?? this.router.url);
    const canonicalUrl = `${SITE_ORIGIN}${path}`;
    const robots = seo.robots ?? 'index, follow';

    this.titleService.setTitle(seo.title);
    this.metaService.updateTag({ name: 'description', content: seo.description });
    this.metaService.updateTag({ name: 'robots', content: robots });

    this.metaService.updateTag({ property: 'og:title', content: seo.title });
    this.metaService.updateTag({ property: 'og:description', content: seo.description });
    this.metaService.updateTag({ property: 'og:url', content: canonicalUrl });

    this.metaService.updateTag({ name: 'twitter:title', content: seo.title });
    this.metaService.updateTag({ name: 'twitter:description', content: seo.description });

    this.updateCanonicalLink(canonicalUrl);
  }

  private findNearestSeoData(snapshot: ActivatedRouteSnapshot): RouteSeoData | undefined {
    let current: ActivatedRouteSnapshot | null = snapshot;
    let found: RouteSeoData | undefined = snapshot.data?.['seo'] as RouteSeoData | undefined;
    while (current?.firstChild) {
      current = current.firstChild;
      if (current.data?.['seo']) {
        found = current.data['seo'] as RouteSeoData;
      }
    }
    return found;
  }

  private normalizePath(rawUrl: string): string {
    const clean = (rawUrl || '/').split('?')[0].split('#')[0];
    if (!clean || clean === '/') {
      return '/';
    }
    return clean.startsWith('/') ? clean : `/${clean}`;
  }

  private updateCanonicalLink(href: string): void {
    const head = this.document.head;
    if (!head) {
      return;
    }
    let link = head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
    if (!link) {
      link = this.document.createElement('link');
      link.setAttribute('rel', 'canonical');
      head.appendChild(link);
    }
    link.setAttribute('href', href);
  }
}
