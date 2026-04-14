import { Component, inject, signal, OnInit, PLATFORM_ID, Inject } from '@angular/core';
import { isPlatformBrowser, CommonModule } from '@angular/common';
import { Router, RouterLink } from '@angular/router';
import { TranslateModule, TranslateService } from '@ngx-translate/core';
import { MatIconModule } from '@angular/material/icon';

interface MetricRow {
  version: string;
  f1: string;
  auc: string;
  precision: string;
  recall: string;
  tp: string;
  fp: string;
  isChoice?: boolean;
}

@Component({
  selector: 'app-project-story',
  standalone: true,
  imports: [CommonModule, RouterLink, TranslateModule, MatIconModule],
  templateUrl: './project-story.component.html',
  styleUrl: './project-story.component.scss',
})
export class ProjectStoryComponent implements OnInit {
  private readonly router = inject(Router);
  private readonly translate = inject(TranslateService);
  private readonly platformId = inject(PLATFORM_ID);

  activeSection = signal('overview');

  comparisonData: MetricRow[] = [
    { version: 'V3 (Ensemble)', f1: '0.7481', auc: '0.9012', precision: '0.7420', recall: '0.7543', tp: '396', fp: '138' },
    { version: 'V4 (Bridge)', f1: '0.7123', auc: '0.9234', precision: '0.6845', recall: '0.7424', tp: '390', fp: '180' },
    { version: 'V5 (Benchmark)', f1: '0.6074', auc: '0.8353', precision: '0.8601', recall: '0.4695', tp: '246', fp: '40' },
    { version: 'V6', f1: '0.5711', auc: '0.8431', precision: '0.7979', recall: '0.4447', tp: '233', fp: '59' },
    { version: 'V7 (Max AUC)', f1: '0.5579', auc: '0.8793', precision: '0.8029', recall: '0.4275', tp: '224', fp: '55' },
    { version: 'V8', f1: '0.5284', auc: '0.8248', precision: '0.6625', recall: '0.4389', tp: '230', fp: '117' },
    { version: 'V9', f1: '0.5404', auc: '0.8471', precision: '0.6136', recall: '0.4828', tp: '253', fp: '159' },
    { version: 'V10', f1: '0.5991', auc: '0.8705', precision: '0.7429', recall: '0.5019', tp: '263', fp: '91' },
    { version: 'V11', f1: '0.6074', auc: '0.8559', precision: '0.7690', recall: '0.5019', tp: '263', fp: '79' },
    { version: 'V11b (Chosen)', f1: '0.6110', auc: '0.8561', precision: '0.7629', recall: '0.5095', tp: '267', fp: '83', isChoice: true },
    { version: 'V12', f1: '0.6085', auc: '0.8602', precision: '0.7204', recall: '0.5267', tp: '335', fp: '130' },
    { version: 'V13', f1: '0.5942', auc: '0.8512', precision: '0.6842', recall: '0.5251', tp: '320', fp: '155' },
    { version: 'V14', f1: '0.5821', auc: '0.8490', precision: '0.6512', recall: '0.5212', tp: '302', fp: '162' }
  ];

  ngOnInit(): void {
    if (isPlatformBrowser(this.platformId)) {
      window.scrollTo(0, 0);

      window.addEventListener('scroll', () => {
        const sections = ['overview', 'tech-stack', 'phase0', 'phase1', 'phase2', 'phase3', 'phase4', 'phase5', 'phase6', 'lessons', 'qa', 'conclusions'];
        for (const section of sections) {
          const el = document.getElementById(section);
          if (el) {
            const rect = el.getBoundingClientRect();
            if (rect.top >= -100 && rect.top <= 400) {
              this.activeSection.set(section);
            }
          }
        }
      });
    }
  }

  returnToDashboard() {
    this.router.navigate(['/']);
  }

  scrollTo(id: string) {
    const el = document.getElementById(id);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth' });
    }
  }
}
