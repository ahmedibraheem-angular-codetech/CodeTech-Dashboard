import { TestBed } from '@angular/core/testing';

import { blankProduct } from '../../models/product.model';
import { ProductDetailInfo } from './product-detail-info';

describe('ProductDetailInfo product code (Figma parity)', () => {
  function render(id: string, code: string) {
    const fixture = TestBed.createComponent(ProductDetailInfo);
    fixture.componentRef.setInput('product', { ...blankProduct(), id, code });
    fixture.componentRef.setInput('locale', 'ar');
    fixture.detectChanges();
    return fixture;
  }

  it('shows the product code, not the internal id', () => {
    const fixture = render('7', 'Pro-00007');
    const value = fixture.nativeElement.querySelector('.detail-field strong') as HTMLElement;

    expect(value.textContent).toContain('Pro-00007');
    expect(value.textContent).not.toMatch(/\b7\b/);
  });

  it('copies the code through the copyCode output', () => {
    const fixture = render('7', 'Pro-00007');
    const copied: string[] = [];
    fixture.componentInstance.copyCode.subscribe((value) => copied.push(value));

    (fixture.nativeElement.querySelector('.detail-field strong button') as HTMLButtonElement).click();

    expect(copied).toEqual(['Pro-00007']);
  });
});
