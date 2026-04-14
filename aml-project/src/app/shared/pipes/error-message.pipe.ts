import { Pipe, PipeTransform, inject } from '@angular/core';
import { TranslateService } from '@ngx-translate/core';

@Pipe({
  name: 'appErrorMessage',
  standalone: true
})
export class ErrorMessagePipe implements PipeTransform {
  private translate = inject(TranslateService);

  transform(value: string): string {
    if (!value) return '';

    // Map common backend English strings to i18n keys
    if (value.toLowerCase().includes('not found on the blockchain')) {
      return this.translate.instant('ERRORS.NOT_FOUND_BLOCKCHAIN');
    }
    if (value.toLowerCase().includes('invalid txid format')) {
      return this.translate.instant('ERRORS.INVALID_FORMAT');
    }
    if (value.toLowerCase().includes('failed to fetch')) {
      return this.translate.instant('ERRORS.NETWORK_ERROR');
    }

    return value;
  }
}
