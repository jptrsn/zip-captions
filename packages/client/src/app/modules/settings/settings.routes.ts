import { Routes } from '@angular/router'
import { SettingsComponent } from './components/settings/settings.component'

export const routes: Routes = [
  {
    path: '',
    component: SettingsComponent,
    data: {
      seo: {
        title: 'Settings — Zip Captions',
        description: 'Configure Zip Captions appearance, languages, transcripts, on-device translation, OBS Studio, and recognition engine.',
        robots: 'noindex, nofollow',
      },
    },
  },
]