import { ComponentFixture, TestBed } from '@angular/core/testing';

import { ScanToolComponent } from './scan-tool-component';

describe('ScanToolComponent', () => {
  let component: ScanToolComponent;
  let fixture: ComponentFixture<ScanToolComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ScanToolComponent]
    })
    .compileComponents();

    fixture = TestBed.createComponent(ScanToolComponent);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
