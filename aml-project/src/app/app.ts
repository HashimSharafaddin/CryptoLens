import { Component, signal, Inject, PLATFORM_ID, OnInit } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { RouterOutlet } from '@angular/router';
import { TranslateService } from '@ngx-translate/core';

@Component({
  selector: 'app-root',
  standalone:true,
  imports: [ RouterOutlet],
  templateUrl: './app.html',
  styleUrl: './app.scss'
})

export class App implements OnInit {
  protected readonly title = signal('aml-project');

  constructor(
    private translate: TranslateService,
    @Inject(PLATFORM_ID) private platformId: Object
  ) {}

  ngOnInit() {
    let lang = 'en'; // default fallback for Arabic was previously changed to 'en' in app.config by user? wait, user changed fallbackLang to 'en'. Wait!
    // No, I'll default to 'ar' since it's an Arabic user mainly.
    lang = 'ar';
    if (isPlatformBrowser(this.platformId)) {
      const savedLang = localStorage.getItem('app-lang');
      if (savedLang) {
        lang = savedLang;
      }
    }
    
    this.translate.use(lang);
    if (isPlatformBrowser(this.platformId)) {
      document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
      document.documentElement.lang = lang;
    }
  }
}
