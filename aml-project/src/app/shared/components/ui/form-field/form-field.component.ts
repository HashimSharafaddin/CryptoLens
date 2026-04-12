import { Component, Input, forwardRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ControlValueAccessor, NG_VALUE_ACCESSOR, ReactiveFormsModule, FormControl } from '@angular/forms';

@Component({
    selector: 'app-form-field',
    standalone: true,
    imports: [CommonModule, ReactiveFormsModule],
    template: `
    <div class="mb-4">
      <label [for]="id" class="block text-sm font-medium text-gray-700 mb-1">{{ label }}</label>
      <div class="relative">
        <input
          [type]="type"
          [id]="id"
          [formControl]="control"
          [placeholder]="placeholder"
          [class.border-red-500]="isInvalid"
          [class.focus:ring-red-500]="isInvalid"
          [class.focus:border-red-500]="isInvalid"
          class="w-full px-4 py-2 border border-gray-300 rounded-lg shadow-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-colors duration-200 outline-none text-gray-900 placeholder-gray-400"
        />
      </div>
      
      @if (isInvalid) {
        <div class="mt-1 text-sm text-red-600 animate-fadeIn">
          @if (control.hasError('required')) {
            <span>{{ label }} is required.</span>
          } @else if (control.hasError('email')) {
            <span>Please enter a valid email address.</span>
          } @else if (control.hasError('minlength')) {
            <span>{{ label }} must be at least {{ control.errors?.['minlength'].requiredLength }} characters.</span>
          } @else if (control.hasError('pattern')) {
             <span>Invalid format.</span>
          } @else if (control.hasError('passwordMismatch')) {
             <span>Passwords do not match.</span>
          }
        </div>
      }
    </div>
  `,
    styles: [`
    @keyframes fadeIn {
      from { opacity: 0; transform: translateY(-4px); }
      to { opacity: 1; transform: translateY(0); }
    }
    .animate-fadeIn {
      animation: fadeIn 0.2s ease-out forwards;
    }
  `]
})
export class FormFieldComponent {
    @Input() label: string = '';
    @Input() type: string = 'text';
    @Input() id: string = '';
    @Input() placeholder: string = '';
    @Input({ required: true }) control!: FormControl;

    get isInvalid(): boolean {
        return this.control ? (this.control.invalid && (this.control.dirty || this.control.touched)) : false;
    }
}
