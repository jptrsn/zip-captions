import { NgModule } from '@angular/core';
import { RouterModule, Routes } from '@angular/router';
import { PeerLandingComponent } from './components/peer-landing/peer-landing.component';
import { ViewBroadcastComponent } from './components/view-broadcast/view-broadcast.component';
import { activeStreamGuard } from '../../guards/active-stream/active-stream.guard';
import { PeerHomeComponent } from './components/peer-home/peer-home.component';

const routes: Routes = [
  { path: '', component: PeerHomeComponent, children: [
    {
      path: '',
      component: PeerLandingComponent,
      canDeactivate: [activeStreamGuard],
      data: {
        seo: {
          title: 'Broadcast & Watch Live Captions Across Devices — Zip Captions',
          description:
            'Stream live closed captions peer-to-peer to audience phones, tablets, or laptops with optional join codes and real-time translation.',
          robots: 'index, follow',
          canonicalPath: '/stream',
        },
      },
    },
    {
      path: ':id',
      component: ViewBroadcastComponent,
      canDeactivate: [activeStreamGuard],
      data: {
        seo: {
          title: 'Live Caption Broadcast — Zip Captions',
          description: 'Watch a live peer-to-peer Zip Captions broadcast session.',
          robots: 'noindex, nofollow',
        },
      },
    }
    ]
  }
  // { path: '', component: PeerLandingComponent, canDeactivate: [activeStreamGuard] },
  // { path: ':id', component: ViewBroadcastComponent, canDeactivate: [activeStreamGuard] }
];

@NgModule({
  imports: [RouterModule.forChild(routes)],
  exports: [RouterModule]
})
export class PeerRoutingModule { }
