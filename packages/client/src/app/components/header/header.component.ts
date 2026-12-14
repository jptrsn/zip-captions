import { Component, ElementRef, HostListener, OnDestroy, OnInit, Renderer2, Signal, ViewChild, ViewEncapsulation, WritableSignal, computed, effect, signal } from '@angular/core';
import { NavigationEnd, NavigationStart, Router } from '@angular/router';

import { animate, style, transition, trigger } from '@angular/animations';
import { toSignal } from '@angular/core/rxjs-interop';
import { Store, select } from '@ngrx/store';
import { Subject, filter, map, takeUntil } from 'rxjs';
import { AppPlatform, AppState } from '../../models/app.model';
import { RecognitionStatus } from '../../models/recognition.model';
import { platformSelector, windowControlsOverlaySelector } from '../../selectors/app.selector';
import { selectIsBroadcasting, selectIsViewing } from '../../selectors/peer.selectors';
import { recognitionStatusSelector } from '../../selectors/recognition.selector';
import { MenuItem } from './header.model';
import { ObsConnectionState } from '../../reducers/obs.reducer';
import { selectObsConnected } from '../../selectors/obs.selectors';
import { selectUserLoggedIn } from '../../selectors/auth.selectors';
import { AuthActions } from '../../actions/auth.actions';
import { selectTranscriptionEnabled } from '../../selectors/settings.selector';
import { DocumentPipService } from '../../services/document-pip/document-pip.service';
@Component({
  selector: 'app-header',
  templateUrl: './header.component.html',
  styleUrls: ['./header.component.scss'],
  animations: [
    trigger('growshrink', [
      transition('true => false', [style({ height: '{{startHeight}}px', opacity: 0 }), animate('.5s ease')], {
        params: { startHeight: 24 }
      }),
      transition('false => true', [style({ height: '{{startHeight}}px', opacity: 0 }), animate('.5s ease')], {
        params: { startHeight: 72 }
      })
    ])
  ],
  encapsulation: ViewEncapsulation.None
})
export class HeaderComponent implements OnInit, OnDestroy {
  @ViewChild('menu', {read: ElementRef}) menuElement!: ElementRef;
  public menuItems: MenuItem[];
  public activeRoute: WritableSignal<string>;
  public showRecordButton: Signal<boolean | undefined>;
  public isActive: Signal<boolean | undefined>;
  public isBroadcasting: Signal<boolean | undefined>;
  public isViewingBroadcast: Signal<boolean | undefined>;
  public windowControlsOverlay: Signal<boolean | undefined>;
  public showObsConnectionState: Signal<boolean | undefined>;
  public isLoggedIn: Signal<boolean | undefined>;
  public transcriptionEnabled: Signal<boolean | undefined>;
  /** The pop-out button: Picture-in-Picture works here, and recognition is running on a caption screen */
  public showPip: Signal<boolean>;
  public isPip: Signal<boolean>;

  private onDestroy$: Subject<void> = new Subject<void>();

  constructor(private router: Router,
              private store: Store<AppState>,
              private renderer: Renderer2,
              private documentPip: DocumentPipService) {

    this.isActive = toSignal(this.store.pipe(
      select(recognitionStatusSelector),
      map((status: RecognitionStatus) => status === RecognitionStatus.connected)
    ));

    this.isBroadcasting = toSignal(this.store.select(selectIsBroadcasting));
    this.isViewingBroadcast = toSignal(this.store.select(selectIsViewing));
    this.showObsConnectionState = toSignal<boolean>(this.store.pipe(select(selectObsConnected), map((state) => state !== ObsConnectionState.uninitialized)));

    this.isLoggedIn = toSignal<boolean | undefined>(this.store.select(selectUserLoggedIn));
    this.transcriptionEnabled = toSignal(this.store.select(selectTranscriptionEnabled));

    this.activeRoute = signal(this.router.url);
    this.router.events.pipe(
      filter((ev) => ev instanceof NavigationStart),
      takeUntil(this.onDestroy$)
    ).subscribe((ev) => {
      this.closeMenu();
    })

    this.menuItems = [
      { label: 'home', routerOutlet: '/'},
      { label: 'stream', routerOutlet: '/stream' },
      { label: 'settings', routerOutlet: '/settings' },
      { label: 'transcript', routerOutlet: '/user/transcripts', loginRequired: true },
      { label: 'auth', routerOutlet: '/user', loginRequired: true },
      { label: 'policies', children: [
        { label: 'privacy', routerOutlet: '/privacy' },
        { label: 'terms', routerOutlet: '/terms' },
        { label: 'cookies', routerOutlet: '/cookies' }
      ]},
      { label: 'support', children: [
        { label: 'github', href: 'https://github.com/jptrsn/zip-captions/issues' },
        { label: 'help', href: 'https://help.zipcaptions.app' },
        { label: 'donate', href: 'https://www.patreon.com/zipcaptions' }
      ]},
      { label: 'about', children: [
        { label: 'about_us', href: 'https://www.zipsolutions.org/about-us.html'},
        { label: 'advisory_board', href: 'https://www.zipsolutions.org/advisory.html'},
        { label: 'testimonials', href: 'https://www.zipsolutions.org/testimonial.html'},
        { label: 'our_story', href: 'https://www.zipsolutions.org/story.html'},
      ]}
    ]
    this.isPip = this.documentPip.isPipActive;
    this.showPip = computed(() => this.documentPip.isSupported && this.documentPip.hasElement() && (!!this.isActive() || this.isPip()));
    this.showRecordButton = toSignal(this.store.pipe(select(platformSelector), map((platform) => platform === AppPlatform.desktop)));

    this.windowControlsOverlay = toSignal(this.store.select(windowControlsOverlaySelector))
  }

  ngOnInit(): void {
    this.router.events.pipe(
      takeUntil(this.onDestroy$),
      filter((ev: any) => ev instanceof NavigationEnd)
    ).subscribe((ev: NavigationEnd) => {
      this.activeRoute.set(ev.url.substring(0, ev.url.indexOf('?')));
    });
  }

  ngOnDestroy(): void {
    this.onDestroy$.next();
  }

  togglePip(): void {
    this.documentPip.toggle();
  }

  /** A viewer joins a broadcast at /stream/<code> and never records, so the recognition buttons don't belong there */
  isViewerRoute(): boolean {
    return (this.router.url ?? '').split('?')[0].startsWith('/stream/');
  }

  @HostListener('document:click', ['$event'])
  onDocumentClick(event: MouseEvent): void {
    const menu = this.menuElement?.nativeElement as HTMLElement | undefined;
    if (!menu?.hasAttribute('open')) {
      return;
    }
    if (!(event.target instanceof Node) || !menu.contains(event.target)) {
      this.closeMenu();
    }
  }

  @HostListener('document:keydown.escape')
  onEscapeKey(): void {
    const menu = this.menuElement?.nativeElement as HTMLElement | undefined;
    if (!menu?.hasAttribute('open')) {
      return;
    }
    const focusInside = document.activeElement instanceof Node && menu.contains(document.activeElement);
    this.closeMenu();
    if (focusInside) {
      (menu.querySelector('summary') as HTMLElement | null)?.focus();
    }
  }

  logout(): void {
    this.store.dispatch(AuthActions.logout());
    this.closeMenu();
  }

  private closeMenu(): void {
    if (this.menuElement?.nativeElement) {
      this.renderer.removeAttribute(this.menuElement.nativeElement, 'open');
    }
  }
}
