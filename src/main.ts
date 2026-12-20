import { bootstrapApplication } from '@angular/platform-browser';
import { provideBrowserGlobalErrorListeners } from '@angular/core';
import { YearResultsPage } from './app/year-results/page';

bootstrapApplication(YearResultsPage, { providers: [provideBrowserGlobalErrorListeners()] }).catch((err) =>
  console.error(err),
);
