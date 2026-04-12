import { Component, OnInit } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { CommonModule } from '@angular/common';
import { LoginForm } from './login-form/login-form';
import { trigger, transition, style, animate } from '@angular/animations';

import { TranslateModule } from '@ngx-translate/core';

@Component({
  standalone: true,
  selector: 'app-login',
  imports: [LoginForm, CommonModule, TranslateModule],
  templateUrl: './login.html',
  styleUrl: './login.scss',
  animations: [
    trigger('authPage', [
      transition(':enter', [
        style({ opacity: 0 }),
        animate('400ms ease-out', style({ opacity: 1 })),
      ]),
    ]),
    trigger('cardSlide', [
      transition(':enter', [
        style({ opacity: 0, transform: 'translateY(24px)' }),
        animate('500ms cubic-bezier(0.22, 1, 0.36, 1)', style({ opacity: 1, transform: 'translateY(0)' })),
      ]),
    ]),
  ],
})


export class LoginPage implements OnInit {
  id: string | null = '';

  constructor(private route: ActivatedRoute) { }

  ngOnInit(): void {
    this.id = this.route.snapshot.paramMap.get('id');
  }


  logoUrl = 'https://miro.medium.com/v2/resize:fit:828/format:webp/1*61udDIHOl3lcq13-W-0aPA.png';
  logoAlt = 'simple image';




}
