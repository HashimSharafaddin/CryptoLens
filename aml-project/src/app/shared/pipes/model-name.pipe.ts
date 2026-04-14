import { Pipe, PipeTransform, inject } from '@angular/core';
import { TranslateService } from '@ngx-translate/core';

@Pipe({
  name: 'modelName',
  standalone: true
})
export class ModelNamePipe implements PipeTransform {
  private translate = inject(TranslateService);

  transform(value: string): string {
    if (!value) return '';

    const key = `DASHBOARD.SCAN.MODELS.${value}`;
    const translated = this.translate.instant(key);

    return translated !== key ? translated : value;
  }
}
