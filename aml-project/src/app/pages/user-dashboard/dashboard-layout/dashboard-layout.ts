import { Component } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { trigger, transition, style, animate } from '@angular/animations';
import { AppNavbar } from './app-navbar/app-navbar';
import { AppSidebar } from './app-sidebar/app-sidebar';

@Component({
  selector: 'app-dashboard-layout',
  standalone: true,
  imports: [RouterOutlet, AppNavbar, AppSidebar],
  templateUrl: './dashboard-layout.html',
  styleUrl: './dashboard-layout.scss',
  animations: [
    trigger('mainFade', [
      transition(':enter', [
        style({ opacity: 0 }),
        animate('300ms ease-out', style({ opacity: 1 })),
      ]),
    ]),
  ],
})
export class DashboardLayout {}
