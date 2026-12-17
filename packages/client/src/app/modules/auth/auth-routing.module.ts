import { NgModule } from '@angular/core';
import { RouterModule, Routes } from '@angular/router';
import { LoginComponent } from './components/login/login.component';

const routes: Routes = [
  {
    path: 'login',
    component: LoginComponent,
    data: {
      seo: {
        title: 'Sign In — Zip Captions',
        description: 'Sign in to Zip Captions to enable locally encrypted transcripts, static broadcast IDs, and settings sync.',
        robots: 'noindex, nofollow',
      },
    },
  },
  { path: '**', redirectTo: 'login', pathMatch: 'full' },
];

@NgModule({
  imports: [
    RouterModule.forChild(routes),
  ],
  exports: [RouterModule]
})
export class AuthRoutingModule { }
