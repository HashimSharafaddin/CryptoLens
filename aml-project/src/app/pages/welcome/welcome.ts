import {Component, OnInit, ViewEncapsulation} from '@angular/core';
import {ActivatedRoute, RouterLink} from '@angular/router';

import { MatCardModule } from '@angular/material/card';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { trigger, transition, style, animate } from '@angular/animations';
import { TranslateModule, TranslateService } from '@ngx-translate/core';
import { CommonModule, isPlatformBrowser } from '@angular/common';
import { Inject, PLATFORM_ID } from '@angular/core';

@Component({
  selector: 'app-welcome',
  imports: [
    RouterLink,
    // RouterOutlet,
    MatCardModule,
    MatFormFieldModule,
    MatInputModule,
    MatButtonModule,
    MatIconModule,
    TranslateModule,
    CommonModule,
  ],
  templateUrl: './welcome.html',
  styleUrl: './welcome.scss',
  encapsulation: ViewEncapsulation.None,
  animations: [
    trigger('fadeIn', [
      transition(':enter', [
        style({ opacity: 0, transform: 'translateY(20px)' }),
        animate('800ms ease-out', style({ opacity: 1, transform: 'translateY(0)' }))
      ])
    ])],
})


export class Welcome implements OnInit {
  activeScenario: 'none' | 'licit' | 'illicit' | 'mixer' = 'none';
  analyzing = false;
  currentLang = 'ar';
  isLangMenuOpen = false;
  isAuthMenuOpen = false;
  
  constructor(
    private route: ActivatedRoute, 
    public translate: TranslateService,
    @Inject(PLATFORM_ID) private platformId: Object
  ) {
    if (isPlatformBrowser(this.platformId)) {
      this.currentLang = localStorage.getItem('app-lang') || this.translate.currentLang || this.translate.defaultLang || 'ar';
    } else {
      this.currentLang = this.translate.currentLang || this.translate.defaultLang || 'ar';
    }
  }

  toggleLanguage() {
    this.currentLang = this.currentLang === 'ar' ? 'en' : 'ar';
    this.applyLanguage();
  }

  setLanguage(lang: string) {
    if (this.currentLang !== lang) {
      this.currentLang = lang;
      this.applyLanguage();
    }
  }

  private applyLanguage() {
    this.translate.use(this.currentLang);
    if (isPlatformBrowser(this.platformId)) {
      localStorage.setItem('app-lang', this.currentLang);
      document.documentElement.dir = this.currentLang === 'ar' ? 'rtl' : 'ltr';
      document.documentElement.lang = this.currentLang;
    }
    this.isLangMenuOpen = false;
  }

  ngOnInit(): void {}

  simulateAnalysis(type: 'licit' | 'illicit' | 'mixer') {
    if (this.analyzing) return;
    this.activeScenario = 'none';
    this.analyzing = true;
    
    // Simulate API delay
    setTimeout(() => {
      this.activeScenario = type;
      this.analyzing = false;
    }, 1500);
  }
}
