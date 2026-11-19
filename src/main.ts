import {provideHttpClient, withInterceptors} from '@angular/common/http';
import {provideZoneChangeDetection} from '@angular/core';
import {bootstrapApplication} from '@angular/platform-browser';
import {provideAnimations} from '@angular/platform-browser/animations';
import {App} from './app/app';
import {mockBackendInterceptor} from './app/mock-backend.interceptor';

bootstrapApplication(App, {
  providers: [
    provideZoneChangeDetection({eventCoalescing: true}),
    provideHttpClient(withInterceptors([mockBackendInterceptor])),
    provideAnimations()
  ]
}).catch(err => console.error(err));
