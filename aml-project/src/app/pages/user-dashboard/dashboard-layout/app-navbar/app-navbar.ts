import { Component, inject, signal, OnInit, Inject, PLATFORM_ID} from '@angular/core';
import { AuthService } from '../../../../core/auth/auth.service';
import {MatIcon} from '@angular/material/icon';
import {ActivatedRoute, RouterLink} from '@angular/router';
import {TranslatePipe, TranslateService} from '@ngx-translate/core';
import {isPlatformBrowser} from '@angular/common';

/**
 * AppNavbar: top bar of the dashboard. Shows user email and a logout button.
 * Uses AuthService.getStoredUser() for display and AuthService.logout() for sign-out.
 * No routerLink for logout so we use a button + click handler to call the service.
 */
@Component({
  selector: 'app-navbar',
  standalone: true,
  imports: [
    MatIcon,
    RouterLink,
    TranslatePipe
  ],
  templateUrl: './app-navbar.html',
  styleUrl: './app-navbar.scss',
})
export class AppNavbar implements OnInit {

  isLangMenuOpen = false;
  isAuthMenuOpen = false;
  currentLang = 'ar';


  private readonly auth = inject(AuthService);

  /** Exposed to template for @if (user(); as u) – reactive so SSR/session updates are safe. */
  user = signal<{ id: number; name: string; email: string } | null>(null);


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


  ngOnInit(): void {
    this.user.set(this.auth.getStoredUser());
  }

  logout(): void {
    this.auth.logout();
  }



}
