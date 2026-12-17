import { NgModule } from '@angular/core';
import { RouterModule, Routes } from '@angular/router';
import { UserHomeComponent } from './components/user-home/user-home.component';
import { userAuthGuard } from '../../guards/user-auth/user-auth.guard';
import { TranscriptsListComponent } from './components/transcripts-list/transcripts-list.component';
import { ViewTranscriptComponent } from './components/view-transcript/view-transcript.component';
import { dbInitializedGuard } from '../../guards/db-initialized.guard';

const routes: Routes = [
  {
    path: '',
    component: UserHomeComponent,
    canActivate: [ userAuthGuard ],
    data: {
      seo: {
        title: 'My Account — Zip Captions',
        description: 'Manage your Zip Captions account and recognition engine preferences.',
        robots: 'noindex, nofollow',
      },
    },
  },
  {
    path: 'transcripts',
    component: TranscriptsListComponent,
    canActivate: [ userAuthGuard ],
    data: {
      seo: {
        title: 'Saved Transcripts — Zip Captions',
        description: 'View and export locally encrypted Zip Captions transcripts.',
        robots: 'noindex, nofollow',
      },
    },
  },
  {
    path: 'transcripts/:id',
    component: ViewTranscriptComponent,
    canActivate: [ userAuthGuard, dbInitializedGuard ],
    data: {
      seo: {
        title: 'View Transcript — Zip Captions',
        description: 'Edit and export your locally encrypted Zip Captions transcript.',
        robots: 'noindex, nofollow',
      },
    },
  }
];

@NgModule({
  imports: [RouterModule.forChild(routes)],
  exports: [RouterModule]
})
export class UserRoutingModule { }
