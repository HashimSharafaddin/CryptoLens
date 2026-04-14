import { Pipe, PipeTransform, inject } from '@angular/core';
import { TranslateService } from '@ngx-translate/core';

@Pipe({
  name: 'featureName',
  standalone: true
})
export class FeatureNamePipe implements PipeTransform {
  private translate = inject(TranslateService);

  transform(value: string): string {
    if (!value) return '';

    // If it starts with 'feature_', replace with behavioral indicator mapping
    if (value.startsWith('feature_')) {
      const num = value.replace('feature_', '');
      const pattern = this.translate.instant('DASHBOARD.SCAN.FEATURES.BEHAVIORAL_INDICATOR');
      return pattern.replace('{{num}}', num);
    }

    // Try to find an exact mapping in the i18n files
    const key = `DASHBOARD.SCAN.FEATURES.${value.toUpperCase()}`;
    const translated = this.translate.instant(key);

    // If translation key exists and is different from the key itself, return it
    if (translated !== key) {
      return translated;
    }

    // Fallback to humanizing the raw technical key
    return value
      .replace(/_/g, ' ')
      .replace(/\b\w/g, (l) => l.toUpperCase());
  }
}
